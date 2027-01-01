import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import regionsData from '../data/world/regions.json';
import { PlayerController, type CircleCollider } from './player/playerController';
import { TouchControls } from './player/touchControls';
import { FollowCamera } from './player/followCamera';
import { AdventureGame } from './game/adventure';
import './style.css';

/**
 * Peak Adventure — Phase 2 + 2.1 world/animation, Phase 3.1 Arin Vale player,
 * Phase 3.1.1 visual quality + camera overhaul (gameplay preserved).
 * Mage pixel style pass: whole game restyled to the reference mood —
 * dusk indigo/plum sky, warm amber sun, deep moss terrain, maroon roofs,
 * violet Resonite glow, gold accents, crisp pixel-grain textures, dark
 * charcoal-maroon UI. Arin: silver hair, maroon star cape, staff Prism,
 * cast/death animations. Story canon and gameplay unchanged.
 * Arin is now a detailed pixel sprite (Darkrise-style billboard in the
 * 3D world, front/back/side facings like the reference reel); world
 * objects stay real 3D. Procedural textures, wind-swayed plants, water,
 * floating particles, pulsing Resonite crystals, idle environmental
 * animation and a smooth cinematic camera — tuned for low-end Android.
 * Region names/ids come from Phase 1 data (data/world/regions.json);
 * this file only adds their 3D placement and environment.
 */

type RegionId =
  | 'skyreach_village' | 'verdant_forest' | 'frostpeak_mountains'
  | 'ancient_ruins' | 'flame_gorge' | 'crystal_cavern' | 'shadow_citadel';

const REGION_POS: Record<RegionId, THREE.Vector2> = {
  skyreach_village: new THREE.Vector2(0, 270),
  verdant_forest: new THREE.Vector2(-220, 175),
  frostpeak_mountains: new THREE.Vector2(-265, -95),
  shadow_citadel: new THREE.Vector2(-120, -260),
  ancient_ruins: new THREE.Vector2(75, -275),
  crystal_cavern: new THREE.Vector2(250, -140),
  flame_gorge: new THREE.Vector2(260, 115),
};

const regionName = new Map<string, string>(
  (regionsData.regions as Array<{ id: string; name: string }>).map((r) => [r.id, r.name]),
);

// ---------- renderer / scene / camera ----------
const app = document.getElementById('app')!;
// Low-end Android profile: fewer pixels/particles, smaller shadow map.
// Adaptive step-down in the render loop lowers pixel ratio further if needed.
const navAny = navigator as Navigator & { deviceMemory?: number };
const LOW_END = (navigator.hardwareConcurrency ?? 8) <= 4
  || (navAny.deviceMemory ?? 8) <= 4
  || Math.min(window.innerWidth, window.innerHeight) < 500;
const PIXEL_CAP = LOW_END ? 1.5 : 2;
const renderer = new THREE.WebGLRenderer({ antialias: !LOW_END, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_CAP));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2438);
scene.fog = new THREE.Fog(0x4a3d55, 400, 1300);

const camera = new THREE.PerspectiveCamera(window.innerHeight > window.innerWidth ? 62 : 50, window.innerWidth / window.innerHeight, 0.5, 2600);
camera.position.set(120, 150, 560);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 55, 60);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.42; // Phase 3.1.1: calmer mobile orbit
controls.zoomSpeed = 0.65;
controls.autoRotateSpeed = -0.35; // gentle idle drift, cancelled on touch
controls.minDistance = 10; // play-mode follow distance limits (world mode widens)
controls.maxDistance = 60;
controls.enablePan = false; // play mode: orbit Arin, no panning away
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = 1.42; // play mode: never drop to ground level
controls.panSpeed = 0.7;
controls.screenSpacePanning = false;
controls.update();

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0xb8a8d8, 0x33402e, 0.78));
const sun = new THREE.DirectionalLight(0xffc98a, 2.05);
sun.position.set(540, 380, 270); // low amber sun: long mage-dusk shadows
sun.castShadow = true;
sun.shadow.mapSize.set(LOW_END ? 1024 : 2048, LOW_END ? 1024 : 2048);
sun.shadow.camera.left = -520; sun.shadow.camera.right = 520;
sun.shadow.camera.top = 520; sun.shadow.camera.bottom = -520;
sun.shadow.camera.far = 1600;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.9;
sun.shadow.radius = 3.5;
scene.add(sun);
const peakGlow = new THREE.PointLight(0x9a6bff, 90000, 620, 1.8);
peakGlow.position.set(0, 235, 0);
scene.add(peakGlow);

// ---------- deterministic random ----------
let seed = 1234567;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a: number, b: number) => a + rand() * (b - a);

// ---------- terrain height ----------
const riverPts = [
  new THREE.Vector2(-235, -70), new THREE.Vector2(-205, 30), new THREE.Vector2(-165, 120),
  new THREE.Vector2(-95, 205), new THREE.Vector2(-35, 300), new THREE.Vector2(45, 365),
];
function distToSegment(p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2): number {
  const ab = b.clone().sub(a); const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  return p.distanceTo(a.clone().add(ab.multiplyScalar(t)));
}
function riverDist(x: number, z: number): number {
  const p = new THREE.Vector2(x, z); let d = Infinity;
  for (let i = 0; i < riverPts.length - 1; i++) d = Math.min(d, distToSegment(p, riverPts[i], riverPts[i + 1]));
  return d;
}
const gauss = (x: number, z: number, c: THREE.Vector2, sigma: number) =>
  Math.exp(-((x - c.x) ** 2 + (z - c.y) ** 2) / (2 * sigma * sigma));

export function terrainHeight(x: number, z: number): number {
  let h = 7 * Math.sin(x * 0.012) + 6 * Math.cos(z * 0.014) + 3.5 * Math.sin((x + z) * 0.03);
  h += 120 * gauss(x, z, new THREE.Vector2(0, 0), 105);                    // the Peak shoulder
  h += 62 * gauss(x, z, REGION_POS.frostpeak_mountains, 95);
  h += 20 * gauss(x, z, REGION_POS.verdant_forest, 110);
  h += 16 * gauss(x, z, REGION_POS.crystal_cavern, 85);
  h += 12 * gauss(x, z, REGION_POS.ancient_ruins, 90);
  h += 34 * gauss(x, z, REGION_POS.shadow_citadel, 85);
  h += 26 * gauss(x, z, new THREE.Vector2(300, 40), 70);                   // gorge rim
  h -= 30 * gauss(x, z, REGION_POS.flame_gorge, 62);                        // gorge floor
  const dEdge = Math.hypot(x, z);
  if (dEdge > 400) h += (dEdge - 400) * 0.55;                               // border ranges
  const village = gauss(x, z, REGION_POS.skyreach_village, 78);
  h = THREE.MathUtils.lerp(h, 14 + 4 * Math.sin(x * 0.05), village * 0.85); // terraced village shelf
  const rd = riverDist(x, z);
  if (rd < 26) h -= (26 - rd) * 0.55;                                       // river carve
  return h;
}

// ---------- materials ----------
const mat = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02, ...opts });
const MAT = {
  wood: mat(0x7a4e2c), darkWood: mat(0x4e3018), stone: mat(0x8d8578), darkStone: mat(0x453f4a),
  cream: mat(0xe8d9b8), tealRoof: mat(0x5e2a3e), redRoof: mat(0x7a2e35), gold: mat(0xd9a441, { metalness: 0.55, roughness: 0.35 }),
  trunk: mat(0x54331c), leaf: mat(0x245c38), leafLight: mat(0x3f7d46), pine: mat(0x173f33),
  snow: mat(0xe9e4f2, { roughness: 0.65 }), rock: mat(0x6f6a72, { flatShading: true }),
  basalt: mat(0x2e2830, { flatShading: true }), sand: mat(0xcbb27f),
  crystal: mat(0xb98cff, { emissive: 0x7a3fe0, emissiveIntensity: 1.2, roughness: 0.2, flatShading: true }),
  crystalViolet: mat(0x9a6bff, { emissive: 0x5e2cc4, emissiveIntensity: 1.15, roughness: 0.2, flatShading: true }),
  lava: mat(0xff5a1f, { emissive: 0xd63c00, emissiveIntensity: 1.7, roughness: 0.4 }),
  water: mat(0x27567a, { transparent: true, opacity: 0.86, roughness: 0.08, metalness: 0.18 }),
  window: mat(0xffd98a, { emissive: 0xffb84d, emissiveIntensity: 1.6 }),
  shadowWall: mat(0x2c2438, { flatShading: true }), ruinStone: mat(0xbfa77e, { flatShading: true }),
};

// ---------- procedural canvas textures (no downloads, low-end friendly) ----------
// Near-white detail maps: they multiply the material colour, adding grain /
// plank / tile / stone detail while keeping the stylized palette.
function canvasTexture(draw: (c: CanvasRenderingContext2D, n: number) => void,
  repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const n = 128;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, n, n);
  draw(ctx, n);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter; // crisp pixel grain, no blur
  tex.anisotropy = 4;
  return tex;
}
const speckle = (alpha: number, count = 900) => (c: CanvasRenderingContext2D, n: number) => {
  for (let i = 0; i < count; i++) {
    const g = 150 + Math.floor(rand() * 105);
    c.fillStyle = `rgba(${g},${g},${g},${alpha})`;
    const px = 2 + Math.floor(rand() * 3) * 2; // chunky pixel blocks on a grid
    c.fillRect(Math.floor(rand() * n / 4) * 4, Math.floor(rand() * n / 4) * 4, px, px);
  }
};
const plankTex = canvasTexture((c, n) => {
  speckle(0.25, 350)(c, n);
  c.strokeStyle = 'rgba(70,45,25,0.55)'; c.lineWidth = 3;
  for (let y = 0; y <= n; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(n, y); c.stroke(); }
  c.strokeStyle = 'rgba(90,60,35,0.35)'; c.lineWidth = 1;
  for (let i = 0; i < 26; i++) { const y = rand() * n; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(n * 0.3, y + rr(-3, 3), n * 0.7, y + rr(-3, 3), n, y); c.stroke(); }
}, 2, 2);
const stoneTex = canvasTexture((c, n) => {
  speckle(0.3, 500)(c, n);
  c.strokeStyle = 'rgba(60,64,72,0.6)'; c.lineWidth = 3;
  for (let y = 0; y <= n; y += 32) { c.beginPath(); c.moveTo(0, y); c.lineTo(n, y); c.stroke(); }
  for (let row = 0; row < 4; row++) for (let x = (row % 2) * 32; x <= n; x += 64) {
    c.beginPath(); c.moveTo(x, row * 32); c.lineTo(x, row * 32 + 32); c.stroke();
  }
}, 2, 2);
const tileTex = canvasTexture((c, n) => {
  c.strokeStyle = 'rgba(40,40,50,0.5)'; c.lineWidth = 3;
  for (let y = 0; y <= n; y += 21) { c.beginPath(); c.moveTo(0, y); c.lineTo(n, y); c.stroke(); }
  c.lineWidth = 2;
  for (let row = 0; row < 7; row++) for (let x = (row % 2) * 16; x <= n; x += 32) {
    c.beginPath(); c.moveTo(x, row * 21); c.lineTo(x, row * 21 + 21); c.stroke();
  }
  speckle(0.18, 300)(c, n);
}, 3, 3);
const barkTex = canvasTexture((c, n) => {
  c.strokeStyle = 'rgba(50,32,18,0.65)';
  for (let i = 0; i < 34; i++) {
    c.lineWidth = 1 + rand() * 3;
    const x = rand() * n;
    c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + rr(-7, 7), n * 0.33, x + rr(-7, 7), n * 0.66, x + rr(-5, 5), n); c.stroke();
  }
}, 1, 2);
const leafTex = canvasTexture((c, n) => {
  speckle(0.4, 1400)(c, n);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 160; i++) { c.beginPath(); c.ellipse(rand() * n, rand() * n, 3, 1.6, rand() * 3, 0, 7); c.fill(); }
}, 2, 2);
const groundTex = canvasTexture(speckle(0.22, 1600), 90, 90);
const dirtTex = canvasTexture(speckle(0.35, 1200), 1, 24);
// Flowing water: streak texture scrolled in the render loop.
const waterTex = canvasTexture((c, n) => {
  c.fillStyle = '#dff4ff'; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 46; i++) {
    c.strokeStyle = `rgba(255,255,255,${0.35 + rand() * 0.5})`;
    c.lineWidth = 1 + rand() * 2.5;
    const y = rand() * n, x = rand() * n, len = 14 + rand() * 42;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y + rr(-4, 4), x + len, y); c.stroke();
  }
  for (let i = 0; i < 30; i++) {
    c.strokeStyle = 'rgba(70,160,220,0.35)'; c.lineWidth = 2;
    const y = rand() * n; c.beginPath(); c.moveTo(rand() * n, y); c.lineTo(rand() * n, y + rr(-3, 3)); c.stroke();
  }
}, 1, 3);
const fallsTex = waterTex.clone(); fallsTex.needsUpdate = true; fallsTex.repeat.set(1, 2);
const lavaTex = canvasTexture((c, n) => {
  c.fillStyle = '#ffd9b0'; c.fillRect(0, 0, n, n);
  for (let i = 0; i < 60; i++) {
    c.fillStyle = `rgba(255,${120 + Math.floor(rand() * 100)},40,${0.3 + rand() * 0.5})`;
    c.beginPath(); c.ellipse(rand() * n, rand() * n, 4 + rand() * 16, 3 + rand() * 8, rand() * 3, 0, 7); c.fill();
  }
}, 4, 4);
MAT.wood.map = plankTex; MAT.darkWood.map = plankTex;
MAT.stone.map = stoneTex; MAT.darkStone.map = stoneTex;
MAT.shadowWall.map = stoneTex; MAT.ruinStone.map = stoneTex; MAT.basalt.map = stoneTex;
MAT.cream.map = canvasTexture(speckle(0.14, 500), 2, 2);
MAT.tealRoof.map = tileTex; MAT.redRoof.map = tileTex;
MAT.trunk.map = barkTex;
MAT.leaf.map = leafTex; MAT.leafLight.map = leafTex; MAT.pine.map = leafTex;
MAT.leaf.flatShading = true; MAT.leafLight.flatShading = true; MAT.pine.flatShading = true;
MAT.sand.map = dirtTex;
MAT.water.map = waterTex;
MAT.lava.map = lavaTex; MAT.lava.emissiveMap = lavaTex;
Object.values(MAT).forEach((m) => { m.needsUpdate = true; });

// ---------- wind sway (GPU vertex shader — no per-frame CPU cost) ----------
const windShaders: Array<{ uniforms: { uTime: { value: number }; uWind: { value: number } } }> = [];
// Phase 2.1: one global gusting wind drives every plant, flag and the
// windmill. uWind is updated once per frame; per-material speed makes
// large trees sway slower than grass. Phase comes from world position,
// so neighbours move together but never in perfect sync.
function addWind(material: THREE.MeshStandardMaterial, strength: number, speed = 1): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uWind = { value: 1 };
    windShaders.push(shader as unknown as { uniforms: { uTime: { value: number }; uWind: { value: number } } });
    shader.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec2 windOrigin = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
       #else
         vec2 windOrigin = vec2(0.0);
       #endif
       float windPhase = uTime * ${(1.7 * speed).toFixed(3)} + windOrigin.x * 0.11 + windOrigin.y * 0.13;
       float windAmt = ${strength.toFixed(3)} * uWind * smoothstep(-2.0, 9.0, position.y);
       transformed.x += (sin(windPhase) + 0.5 * sin(windPhase * 2.3)) * windAmt;
       transformed.z += cos(windPhase * 0.8) * windAmt * 0.6;`);
  };
  material.customProgramCacheKey = () => `wind-${strength}-${speed}`;
}
addWind(MAT.leaf, 0.55, 0.75);      // big canopies: slow, heavy sway
addWind(MAT.leafLight, 0.7, 0.95);
addWind(MAT.pine, 0.3, 0.6);

// ---------- idle-animation registries ----------
interface Bobbing { obj: THREE.Object3D; baseY: number; phase: number; amp: number; spin: number }
const bobbing: Bobbing[] = [];
const crystalGroups: Bobbing[] = [];
const pulseMats = new Set<THREE.MeshStandardMaterial>([MAT.crystal, MAT.crystalViolet]);
let ferryBoat: THREE.Group | null = null;
let heartCanopy: THREE.Mesh | null = null;

// ---------- terrain mesh with painted vertex colours ----------
{
  const SIZE = 980, SEG = 190;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color(0x3d7a3e), cForest = new THREE.Color(0x1e4d2c),
    cSnow = new THREE.Color(0xe9e4f2), cRock = new THREE.Color(0x6f6a72),
    cVolcanic = new THREE.Color(0x3d2a2c), cCrystal = new THREE.Color(0x55447c),
    cShadow = new THREE.Color(0x352c44), cSand = new THREE.Color(0xcbb27f),
    cVillage = new THREE.Color(0x4f8a44), cMeadow = new THREE.Color(0x6aa653),
    cDry = new THREE.Color(0x9a9a55), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z);
    pos.setY(i, h);
    tmp.copy(cGrass);
    tmp.lerp(cForest, gauss(x, z, REGION_POS.verdant_forest, 120));
    tmp.lerp(cVillage, gauss(x, z, REGION_POS.skyreach_village, 85));
    tmp.lerp(cSand, gauss(x, z, REGION_POS.ancient_ruins, 95));
    tmp.lerp(cCrystal, gauss(x, z, REGION_POS.crystal_cavern, 90) * 0.8);
    tmp.lerp(cShadow, gauss(x, z, REGION_POS.shadow_citadel, 95));
    tmp.lerp(cVolcanic, gauss(x, z, REGION_POS.flame_gorge, 95));
    // Phase 3.1.1: meadow/dry-grass patches so grass is never one flat green
    const patch = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.sin(z * 0.031) * 2.1)
      * Math.sin(z * 0.052 + Math.sin(x * 0.027) * 1.7);
    if (h < 56) tmp.lerp(patch > 0.62 ? cMeadow : cDry, Math.abs(patch - 0.5) * 0.55);
    // sandy banks where terrain meets the river
    const rd = riverDist(x, z);
    if (rd < 21 && h < 42) tmp.lerp(cSand, THREE.MathUtils.clamp((21 - rd) / 11, 0, 1) * 0.6);
    // exposed rock on steep slopes (finite-difference gradient)
    const slope = Math.max(Math.abs(terrainHeight(x + 4, z) - h),
      Math.abs(terrainHeight(x, z + 4) - h)) / 4;
    tmp.lerp(cRock, THREE.MathUtils.clamp((slope - 0.55) / 0.85, 0, 0.75));
    tmp.lerp(cRock, THREE.MathUtils.clamp((h - 42) / 45, 0, 0.85));
    tmp.lerp(cSnow, THREE.MathUtils.clamp((h - 78) / 38, 0, 1));
    const jitter = 0.94 + 0.1 * Math.abs(Math.sin(x * 12.9898 + z * 78.233));
    colors[i * 3] = tmp.r * jitter; colors[i * 3 + 1] = tmp.g * jitter; colors[i * 3 + 2] = tmp.b * jitter;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: groundTex }));
  terrain.receiveShadow = true;
  terrain.name = 'auralis-terrain';
  scene.add(terrain);
}

// ---------- sky dome, sun disc, clouds ----------
{
  const skyGeo = new THREE.SphereGeometry(1500, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x232038) }, mid: { value: new THREE.Color(0x6b5570) }, low: { value: new THREE.Color(0xe8b07a) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 low;
      void main(){ float t = clamp(normalize(vP).y, -0.08, 1.0);
        vec3 c = t < 0.22 ? mix(low, mid, smoothstep(-0.08, 0.22, t)) : mix(mid, top, smoothstep(0.22, 0.85, t));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));
}
const clouds = new THREE.Group();
{
  const cloudMat = mat(0xe8dff0, { transparent: true, opacity: 0.8, roughness: 1 });
  const puff = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 26; i++) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(puff, cloudMat);
      m.position.set(j * rr(9, 15) - n * 6, rr(-2, 2), rr(-5, 5));
      m.scale.set(rr(11, 20), rr(3.5, 5.5), rr(7, 11));
      cloud.add(m);
    }
    const a = rand() * Math.PI * 2, d = rr(180, 620);
    const layerY = i % 2 === 0 ? rr(215, 250) : rr(265, 315); // two cloud layers
    cloud.position.set(Math.cos(a) * d, layerY, Math.sin(a) * d);
    cloud.userData.speed = layerY > 260 ? rr(3.6, 5) : rr(1.6, 2.6); // high layer faster
    clouds.add(cloud);
  }
  scene.add(clouds);
}

// ---------- the Peak (central landmark) ----------
const peakRings: THREE.Mesh[] = [];
{
  const peak = new THREE.Group(); peak.name = 'the-peak';
  const coneGeo = new THREE.ConeGeometry(150, 300, 42, 9);
  const p = coneGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.13 * Math.sin(Math.atan2(z, x) * 7 + y * 0.045) + 0.07 * Math.sin(y * 0.11);
    p.setX(i, x * n); p.setZ(i, z * n);
  }
  coneGeo.computeVertexNormals();
  const mountain = new THREE.Mesh(coneGeo, mat(0x5c5468, { flatShading: true }));
  mountain.position.y = 128; mountain.castShadow = true; mountain.receiveShadow = true;
  peak.add(mountain);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(58, 118, 36, 4), MAT.snow);
  cap.position.y = 219; cap.castShadow = true;
  peak.add(cap);
  // Resonite spire + orbiting Veyr rings
  const spire = new THREE.Mesh(new THREE.OctahedronGeometry(17, 0), MAT.crystal);
  spire.scale.set(0.62, 3.1, 0.62); spire.position.y = 318; spire.name = 'resonite-spire';
  peak.add(spire);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(46 - i * 9, 1.6, 8, 64),
      mat(0xc9a24d, { metalness: 0.75, roughness: 0.3, emissive: 0x6b4a00, emissiveIntensity: 0.35 }));
    ring.position.y = 292 - i * 26;
    ring.rotation.x = Math.PI / 2 + (i - 1) * 0.24;
    peakRings.push(ring); peak.add(ring);
  }
  scene.add(peak);
}

// ---------- water: river ribbon + village lake ----------
const waterMeshes: THREE.Mesh[] = [];
function ribbon(points: THREE.Vector2[], width: number, material: THREE.Material, lift = 0.55, yOverride?: number): THREE.Mesh {
  const verts: number[] = [], idx: number[] = [], uvs: number[] = [];
  points.forEach((pt, i) => {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    const dir = next.clone().sub(prev).normalize();
    const side = new THREE.Vector2(-dir.y, dir.x).multiplyScalar(width / 2);
    for (const s of [-1, 1]) {
      const x = pt.x + side.x * s, z = pt.y + side.y * s;
      verts.push(x, yOverride ?? terrainHeight(x, z) + lift, z);
      uvs.push(s < 0 ? 0 : 1, i * 0.4);
    }
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
{
  const curve = new THREE.CatmullRomCurve3(riverPts.map((p) => new THREE.Vector3(p.x, 0, p.y)));
  const pts = curve.getPoints(60).map((v) => new THREE.Vector2(v.x, v.z));
  const river = ribbon(pts, 17, MAT.water, 0);
  // sit the river surface just above its carved bed
  const rp = river.geometry.attributes.position;
  for (let i = 0; i < rp.count; i++) rp.setY(i, terrainHeight(rp.getX(i), rp.getZ(i)) + 3.2);
  river.geometry.computeVertexNormals();
  waterMeshes.push(river);
  const shore = new THREE.Mesh(new THREE.CircleGeometry(65, 40), MAT.sand);
  shore.rotation.x = -Math.PI / 2;
  shore.position.set(95, terrainHeight(95, 345) + 2.05, 345);
  shore.receiveShadow = true;
  scene.add(shore);
  const lake = new THREE.Mesh(new THREE.CircleGeometry(58, 40), MAT.water);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(95, terrainHeight(95, 345) + 2.4, 345);
  lake.receiveShadow = true;
  scene.add(lake); waterMeshes.push(lake);
  const falls = new THREE.Mesh(new THREE.PlaneGeometry(13, 46),
    mat(0xa8c8e8, { transparent: true, opacity: 0.75, roughness: 0.1, side: THREE.DoubleSide, map: fallsTex }));
  falls.position.set(-222, terrainHeight(-222, -38) + 16, -38);
  falls.rotation.y = 0.7;
  scene.add(falls); waterMeshes.push(falls);
}

// ---------- paths connecting the regions ----------
const pathMat = mat(0xbfa77e, { roughness: 1, map: dirtTex });
const pathEdgeMat = mat(0xa68f5e, { roughness: 1, map: dirtTex, transparent: true, opacity: 0.38 });
function path(a: THREE.Vector2, b: THREE.Vector2, bend = 0.18): void {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const side = new THREE.Vector2(-(b.y - a.y), b.x - a.x).normalize().multiplyScalar(a.distanceTo(b) * bend);
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(a.x, 0, a.y),
    new THREE.Vector3(mid.x + side.x, 0, mid.y + side.y),
    new THREE.Vector3(b.x, 0, b.y));
  const pts = curve.getPoints(36).map((v) => new THREE.Vector2(v.x, v.z));
  ribbon(pts, 12.5, pathEdgeMat, 0.32); // soft worn edge blends path into grass
  ribbon(pts, 8, pathMat, 0.5);
}
path(REGION_POS.skyreach_village, REGION_POS.verdant_forest);
path(REGION_POS.skyreach_village, REGION_POS.flame_gorge, -0.22);
path(REGION_POS.verdant_forest, REGION_POS.frostpeak_mountains);
path(REGION_POS.flame_gorge, REGION_POS.crystal_cavern);
path(REGION_POS.crystal_cavern, REGION_POS.ancient_ruins);
path(REGION_POS.ancient_ruins, REGION_POS.shadow_citadel);
path(REGION_POS.shadow_citadel, REGION_POS.frostpeak_mountains);
path(REGION_POS.skyreach_village, new THREE.Vector2(28, 128), 0.1); // Peak viewpoint trail

// ---------- shared builders ----------
function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
// Phase 3.1.1: detailed village architecture. All small parts are merged
// per material, so a detailed house costs ~6 draw calls, not ~25.
type BoxSpec = [number, number, number, number, number, number, number?, number?, number?];
function mergedBoxes(specs: BoxSpec[], material: THREE.Material): THREE.Mesh {
  const geos = specs.map(([w, h, d, x, y, z, rx = 0, rz = 0, ry = 0]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), material);
  geos.forEach((g) => g.dispose());
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
/** Proper gabled roof (ridge front-to-back) with overhangs and UVs. */
function gableRoof(w: number, h: number, d: number, material: THREE.Material): THREE.Mesh {
  const x = w / 2, z = d / 2;
  const A = [-x, 0, -z], B = [x, 0, -z], C = [x, 0, z], D = [-x, 0, z];
  const R1 = [0, h, -z], R2 = [0, h, z];
  const tris = [
    A, R1, R2, A, R2, D,       // left slope
    B, C, R2, B, R2, R1,       // right slope
    D, C, R2,                  // front gable
    B, A, R1,                  // back gable
  ];
  const pos: number[] = [], uv: number[] = [];
  for (const v of tris) { pos.push(v[0], v[1], v[2]); uv.push((v[0] + x) / 6, (v[1] + v[2]) / 6); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function house(x: number, z: number, s = 1, wall: THREE.Material = MAT.cream, roof: THREE.Material = MAT.tealRoof, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  const y = terrainHeight(x, z);
  g.position.set(x, y, z); g.rotation.y = rotY;
  // deterministic per-house variation (tint, shutters, awning, clutter)
  const variant = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  const wallMat = (wall as THREE.MeshStandardMaterial).clone();
  wallMat.color.offsetHSL((variant - 0.5) * 0.03, 0.02, (variant - 0.5) * 0.07);
  const roofMat = (roof as THREE.MeshStandardMaterial).clone();
  roofMat.color.offsetHSL((variant - 0.5) * 0.04, 0, (variant - 0.5) * 0.06);
  const B = (w: number, h: number, d: number, bx: number, by: number, bz: number, rx = 0, rz = 0): BoxSpec =>
    [w * s, h * s, d * s, bx * s, by * s, bz * s, rx, rz];
  // walls + gable infill
  g.add(box(13 * s, 8 * s, 11 * s, wallMat, 0, 4.6 * s, 0));
  const gable = gableRoof(12.6 * s, 4.6 * s, 10.6 * s, wallMat);
  gable.position.y = 8.6 * s; g.add(gable);
  // roof with overhang + ridge beam
  const r = gableRoof(15.6 * s, 5.6 * s, 13.4 * s, roofMat);
  r.position.y = 8.9 * s; g.add(r);
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * s, 0.42 * s, 13.6 * s, 8), MAT.darkWood);
  ridge.rotation.x = Math.PI / 2; ridge.position.y = 14.55 * s; ridge.castShadow = true; g.add(ridge);
  // timber framing, door, window frames/mullions, eave beams (merged)
  const timber: BoxSpec[] = [
    B(0.7, 8.4, 0.7, -6.4, 4.6, -5.4), B(0.7, 8.4, 0.7, 6.4, 4.6, -5.4),
    B(0.7, 8.4, 0.7, -6.4, 4.6, 5.4), B(0.7, 8.4, 0.7, 6.4, 4.6, 5.4),
    B(13.4, 0.65, 0.5, 0, 8.35, 5.55), B(13.4, 0.65, 0.5, 0, 1.15, 5.55),
    B(13.4, 0.65, 0.5, 0, 8.35, -5.55), B(0.5, 0.65, 11.4, -6.55, 8.35, 0),
    B(0.5, 0.65, 11.4, 6.55, 8.35, 0),
    B(3.4, 5.8, 0.45, 0, 3.5, 5.62),                       // door panel
    B(0.45, 6.2, 0.6, -1.85, 3.7, 5.6), B(0.45, 6.2, 0.6, 1.85, 3.7, 5.6),
    B(4.2, 0.5, 0.6, 0, 6.9, 5.6),                          // door lintel
    B(0.18, 2.3, 0.2, -3.9, 5.3, 5.78), B(2.3, 0.18, 0.2, -3.9, 5.3, 5.78),
    B(0.18, 2.3, 0.2, 3.9, 5.3, 5.78), B(2.3, 0.18, 0.2, 3.9, 5.3, 5.78),
    B(0.2, 2.3, 0.18, -6.72, 5.3, 0), B(0.2, 0.18, 2.3, -6.72, 5.3, 0),
    B(0.2, 2.3, 0.18, 6.72, 5.3, 0), B(0.2, 0.18, 2.3, 6.72, 5.3, 0),
  ];
  if (variant > 0.45) timber.push(B(6.4, 0.35, 3.4, 0, 7.35, 7.1, -0.42)); // door awning
  g.add(mergedBoxes(timber, MAT.darkWood));
  // glowing windows front + sides (merged)
  g.add(mergedBoxes([
    B(2.5, 2.5, 0.3, -3.9, 5.3, 5.6), B(2.5, 2.5, 0.3, 3.9, 5.3, 5.6),
    B(0.3, 2.5, 2.5, -6.58, 5.3, 0), B(0.3, 2.5, 2.5, 6.58, 5.3, 0),
    B(1.5, 1.5, 0.3, 0, 10.6, 5.45),                        // attic window
  ], MAT.window));
  // shutters in roof colour + flower boxes
  g.add(mergedBoxes([
    B(1.05, 2.8, 0.22, -5.75, 5.3, 5.62), B(1.05, 2.8, 0.22, -2.05, 5.3, 5.62),
    B(1.05, 2.8, 0.22, 2.05, 5.3, 5.62), B(1.05, 2.8, 0.22, 5.75, 5.3, 5.62),
    B(3.1, 0.55, 0.8, -3.9, 3.85, 5.95), B(3.1, 0.55, 0.8, 3.9, 3.85, 5.95),
  ], roofMat));
  g.add(mergedBoxes([
    B(0.55, 0.55, 0.55, -4.7, 4.35, 5.95), B(0.55, 0.55, 0.55, -3.9, 4.45, 5.95),
    B(0.55, 0.55, 0.55, -3.1, 4.35, 5.95), B(0.55, 0.55, 0.55, 3.1, 4.4, 5.95),
    B(0.55, 0.55, 0.55, 3.9, 4.35, 5.95), B(0.55, 0.55, 0.55, 4.7, 4.45, 5.95),
  ], variant > 0.5 ? mat(0xe86a92, { flatShading: true }) : mat(0xffd23f, { flatShading: true })));
  // stone foundation, chimney + cap, door step (merged)
  g.add(mergedBoxes([
    B(14.2, 1.5, 12.2, 0, 0.45, 0),
    B(1.7, 5.2, 1.7, 4.3, 12.6, -2.6), B(2.3, 0.55, 2.3, 4.3, 15.35, -2.6),
    B(4.6, 0.55, 2.2, 0, 0.55, 6.9), B(3.8, 0.5, 1.5, 0, 1.0, 6.45),
  ], MAT.stone));
  // lived-in clutter on some houses: barrel + crate, grounded beside wall
  if (variant > 0.3) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * s, 0.9 * s, 2.5 * s, 10), MAT.wood);
    barrel.position.set(-7.6 * s, 1.25 * s, 4.2 * s);
    barrel.castShadow = true; barrel.receiveShadow = true; g.add(barrel);
    g.add(box(2.1 * s, 2.1 * s, 2.1 * s, MAT.wood, 7.7 * s, 1.05 * s, 3.4 * s));
  }
  scene.add(g);
  return g;
}
function tower(x: number, z: number, h: number, r: number, wall: THREE.Material, roof: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, terrainHeight(x, z), z);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r, h, 12), wall);
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 1.35, r * 2.1, 12), roof);
  cap.position.y = h + r; cap.castShadow = true; g.add(cap);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    g.add(box(1.5, 2.6, 0.4, MAT.window, Math.cos(a) * r * 0.92, h * (0.45 + 0.14 * i), Math.sin(a) * r * 0.92));
  }
  scene.add(g);
  return g;
}
function crystalCluster(x: number, z: number, s = 1, material: THREE.Material = MAT.crystal): void {
  const g = new THREE.Group();
  g.position.set(x, terrainHeight(x, z), z);
  if (material instanceof THREE.MeshStandardMaterial) pulseMats.add(material);
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(rr(2.2, 4.4) * s, 0), material);
    c.scale.y = rr(2.2, 3.6);
    c.position.set(rr(-4, 4) * s, rr(3, 7) * s, rr(-4, 4) * s);
    c.rotation.set(rr(-0.3, 0.3), rand() * Math.PI, rr(-0.3, 0.3));
    c.castShadow = true;
    g.add(c);
  }
  scene.add(g);
  crystalGroups.push({ obj: g, baseY: g.position.y, phase: rand() * Math.PI * 2, amp: 0.55 * s, spin: rr(0.05, 0.14) });
}
function label(text: string, pos: THREE.Vector2, height: number): void {
  const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(24,16,28,0.68)';
  ctx.beginPath(); ctx.roundRect(70, 22, 500, 84, 42); ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.85)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#fff3cf'; ctx.font = '600 44px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 320, 66);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false,
  }));
  sprite.scale.set(96, 19.2, 1);
  sprite.position.set(pos.x, terrainHeight(pos.x, pos.y) + height, pos.y);
  scene.add(sprite);
}

// Camera occluders (Phase 3.1.1): analytic cylinders for trees/pines so
// the follow camera can pull in instead of hiding Arin behind foliage.
const treeOccluders: Array<{ x: number; z: number; radius: number; height: number }> = [];

// ---------- instanced nature (trees, pines, rocks) ----------
function scatter(count: number, accept: (x: number, z: number) => boolean): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  let guard = count * 30;
  while (out.length < count && guard-- > 0) {
    const a = rand() * Math.PI * 2, d = 95 + Math.pow(rand(), 0.7) * 360;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (accept(x, z)) out.push(new THREE.Vector2(x, z));
  }
  return out;
}
const dummy = new THREE.Object3D();
function instanced(geo: THREE.BufferGeometry, material: THREE.Material, spots: THREE.Vector2[],
  place: (p: THREE.Vector2, i: number) => void): void {
  const mesh = new THREE.InstancedMesh(geo, material, spots.length);
  spots.forEach((p, i) => { place(p, i); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
}
{
  const nearRegion = (x: number, z: number, r: number) =>
    Object.values(REGION_POS).some((c) => Math.hypot(x - c.x, z - c.y) < r);
  const treeSpots = scatter(520, (x, z) => {
    const h = terrainHeight(x, z);
    return h > 2 && h < 62 && riverDist(x, z) > 16
      && Math.hypot(x - REGION_POS.flame_gorge.x, z - REGION_POS.flame_gorge.y) > 95
      && Math.hypot(x - REGION_POS.shadow_citadel.x, z - REGION_POS.shadow_citadel.y) > 80
      && Math.hypot(x, z - 270) > 62; // keep village clearing open
  });
  // Phase 3.1.1 layered trees: tapered trunk + branches + 3 foliage blobs
  // with per-tree scale/rotation/tint, so no two trees read identical.
  const treeXf = treeSpots.map((p) => ({ p, s: rr(0.8, 1.75), rot: rand() * Math.PI * 2 }));
  treeXf.forEach(({ p, s: ts }) => treeOccluders.push({ x: p.x, z: p.y, radius: 4.6 * ts, height: 17 * ts }));
  instanced(new THREE.CylinderGeometry(0.5, 1.05, 7.5, 7), MAT.trunk, treeSpots, (p, i) => {
    const { s: ts, rot } = treeXf[i];
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + 3.4 * ts, p.y);
    dummy.scale.setScalar(ts); dummy.rotation.set(0, rot, 0);
  });
  const branchGeo = new THREE.CylinderGeometry(0.16, 0.42, 5.2, 6);
  branchGeo.translate(0, 2.6, 0); branchGeo.rotateZ(0.72);
  instanced(branchGeo, MAT.trunk, [...treeSpots, ...treeSpots], (p, i) => {
    const { s: ts, rot } = treeXf[i % treeSpots.length];
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + 6.4 * ts, p.y);
    dummy.scale.setScalar(ts);
    dummy.rotation.set(0, rot + (i >= treeSpots.length ? Math.PI * 0.9 : 0.4), 0);
  });
  const canopyMat = mat(0xffffff, { flatShading: true, map: leafTex });
  addWind(canopyMat, 0.6, 0.75);
  const canopyGreens = [0x245c38, 0x2f6e3e, 0x3f7d46, 0x1e4d34, 0x6e2a3e].map((c) => new THREE.Color(c)); // deep greens + one maroon accent
  const canopyLayer = (radius: number, yOff: number, xzOff: number, shrink: number) => {
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(radius, 1), canopyMat, treeSpots.length);
    treeXf.forEach(({ p, s: ts, rot }, i) => {
      dummy.position.set(
        p.x + Math.sin(rot) * xzOff * ts,
        terrainHeight(p.x, p.y) + yOff * ts,
        p.y + Math.cos(rot) * xzOff * ts);
      dummy.scale.set(ts * shrink, ts * shrink * rr(0.88, 1.18), ts * shrink);
      dummy.rotation.set(0, rot + i, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, canopyGreens[i % canopyGreens.length]);
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  };
  canopyLayer(5.4, 10.6, 0, 1);       // main canopy
  canopyLayer(3.9, 14.4, 1.1, 0.92);  // crown
  canopyLayer(3.3, 8.9, 3.4, 0.85);   // side blob
  const pineSpots = scatter(240, (x, z) => {
    const h = terrainHeight(x, z);
    return h > 26 && h < 95 && riverDist(x, z) > 14 && !nearRegion(x, z, 34);
  });
  const pineXf = pineSpots.map((p) => ({ p, s: rr(0.8, 1.65), rot: rand() * Math.PI * 2 }));
  pineXf.forEach(({ p, s: ps }) => treeOccluders.push({ x: p.x, z: p.y, radius: 3.8 * ps, height: 19 * ps }));
  instanced(new THREE.CylinderGeometry(0.45, 0.8, 5, 7), MAT.trunk, pineSpots, (p, i) => {
    const { s: ps, rot } = pineXf[i];
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + 2.2 * ps, p.y);
    dummy.scale.setScalar(ps); dummy.rotation.set(0, rot, 0);
  });
  // three stacked pine tiers instead of one cone
  for (const [radius, height, yOff] of [[4.7, 9.5, 7.2], [3.55, 8.5, 11.4], [2.3, 7.5, 15.2]] as const) {
    instanced(new THREE.ConeGeometry(radius, height, 9), MAT.pine, pineSpots, (p, i) => {
      const { s: ps, rot } = pineXf[i];
      dummy.position.set(p.x, terrainHeight(p.x, p.y) + yOff * ps, p.y);
      dummy.scale.setScalar(ps); dummy.rotation.set(0, rot, 0);
    });
  }
  const rockSpots = scatter(260, (x, z) => terrainHeight(x, z) > 0 && riverDist(x, z) > 12);
  instanced(new THREE.DodecahedronGeometry(3, 0), MAT.rock, rockSpots, (p) => {
    const sy = rr(0.4, 1.4);
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + 1.15 * sy, p.y);
    dummy.scale.set(rr(0.5, 2.1), sy, rr(0.5, 2.1));
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  });
}

// ---------- animated plants: grass tufts, flowers, river reeds ----------
{
  const grassMat = mat(0x3d7a3e, { flatShading: true });
  addWind(grassMat, 1.1, 1.45);
  const blade = new THREE.ConeGeometry(0.6, 3.4, 5);
  blade.translate(0, 1.7, 0);
  const grassSpots = scatter(LOW_END ? 1300 : 2400, (x, z) => {
    const h = terrainHeight(x, z);
    return h > 1 && h < 58 && riverDist(x, z) > 13
      && Math.hypot(x - REGION_POS.flame_gorge.x, z - REGION_POS.flame_gorge.y) > 88
      && Math.hypot(x - REGION_POS.shadow_citadel.x, z - REGION_POS.shadow_citadel.y) > 72;
  });
  instanced(blade, grassMat, grassSpots, (p) => {
    dummy.position.set(p.x, terrainHeight(p.x, p.y) - 0.2, p.y);
    dummy.scale.set(rr(0.8, 1.6), rr(0.8, 1.9), rr(0.8, 1.6));
    dummy.rotation.set(rr(-0.14, 0.14), rand() * Math.PI, rr(-0.14, 0.14));
  });
  // flowers: tiny 3D heads on stems, per-instance colour
  const flowerSpots = scatter(LOW_END ? 260 : 480, (x, z) => {
    const h = terrainHeight(x, z);
    return h > 2 && h < 50 && riverDist(x, z) > 15
      && Math.hypot(x - REGION_POS.flame_gorge.x, z - REGION_POS.flame_gorge.y) > 95;
  });
  const flowerMat = mat(0xffffff, { flatShading: true, emissive: 0x222222 });
  addWind(flowerMat, 0.9, 1.2);
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.85, 0), flowerMat, flowerSpots.length);
  const flowerColors = [0xd65a8a, 0xd9a441, 0x9a6bff, 0xe07a4a, 0xe8dcc0].map((c) => new THREE.Color(c));
  const flowerHeights = flowerSpots.map(() => rr(2.1, 3.1));
  flowerSpots.forEach((p, i) => {
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + flowerHeights[i], p.y);
    dummy.scale.setScalar(rr(0.7, 1.3));
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, flowerColors[i % flowerColors.length]);
  });
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  scene.add(flowers);
  // reeds hugging the river banks
  const reedMat = mat(0x256b52, { flatShading: true });
  addWind(reedMat, 1.3, 1.1);
  const reedSpots: THREE.Vector2[] = [];
  for (let i = 0; i < (LOW_END ? 160 : 300); i++) {
    const seg = Math.floor(rand() * (riverPts.length - 1));
    const t = rand();
    const x = THREE.MathUtils.lerp(riverPts[seg].x, riverPts[seg + 1].x, t) + rr(-13, 13);
    const z = THREE.MathUtils.lerp(riverPts[seg].y, riverPts[seg + 1].y, t) + rr(-13, 13);
    reedSpots.push(new THREE.Vector2(x, z));
  }
  const reed = new THREE.ConeGeometry(0.35, 6.5, 5);
  reed.translate(0, 3.2, 0);
  instanced(reed, reedMat, reedSpots, (p) => {
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + 1.2, p.y);
    dummy.scale.set(1, rr(0.7, 1.4), 1);
    dummy.rotation.set(rr(-0.1, 0.1), rand() * Math.PI, rr(-0.1, 0.1));
  });
  // flower stems bend with the same wind as the heads above them
  const stemMat = mat(0x245c38, { flatShading: true });
  addWind(stemMat, 0.85, 1.2);
  const stem = new THREE.CylinderGeometry(0.09, 0.16, 3, 5);
  stem.translate(0, 1.5, 0);
  instanced(stem, stemMat, flowerSpots, (p, i) => {
    dummy.position.set(p.x, terrainHeight(p.x, p.y) - 0.1, p.y);
    dummy.scale.set(1, flowerHeights[i] / 3, 1); // stem top meets its flower head
    dummy.rotation.set(0, 0, 0);
  });
  // bushes: rounded leafy blobs with subtle leaf movement
  const bushMat = mat(0x2a5c3a, { flatShading: true, map: leafTex });
  addWind(bushMat, 0.4, 0.9);
  const bushSpots = scatter(LOW_END ? 180 : 320, (x, z) => {
    const h = terrainHeight(x, z);
    return h > 1 && h < 66 && riverDist(x, z) > 14
      && Math.hypot(x - REGION_POS.flame_gorge.x, z - REGION_POS.flame_gorge.y) > 92
      && Math.hypot(x - REGION_POS.shadow_citadel.x, z - REGION_POS.shadow_citadel.y) > 76;
  });
  instanced(new THREE.IcosahedronGeometry(2.6, 1), bushMat, bushSpots, (p) => {
    const sy = rr(0.65, 1.2);
    dummy.position.set(p.x, terrainHeight(p.x, p.y) + 2.05 * sy, p.y);
    dummy.scale.set(rr(0.8, 1.9), sy, rr(0.8, 1.9));
    dummy.rotation.set(0, rand() * Math.PI, 0);
  });
}

// ---------- Skyreach Village (starting region, most detail) ----------
let windmillBlades: THREE.Group;
{
  const c = REGION_POS.skyreach_village;
  // terraced houses in two arcs facing the Peak
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 1.5 + Math.PI * 0.72;
    const d = i % 2 === 0 ? 34 : 52;
    house(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.82, rr(0.85, 1.2),
      MAT.cream, i % 3 === 0 ? MAT.redRoof : MAT.tealRoof, -a + Math.PI / 2);
  }
  // Vale Workshop — bigger, with forge chimney, awning and crystal sign
  const ws = house(c.x - 14, c.y + 6, 1.55, mat(0xe8d3ae), MAT.redRoof, 0.25);
  ws.name = 'vale-workshop';
  ws.add(box(15, 0.6, 7, MAT.tealRoof, 0, 7.6, 9.5));
  const sign = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 0), MAT.crystal);
  sign.scale.y = 2.2; sign.position.set(8.6, 10.5, 8.6); ws.add(sign);
  // Ferry Dock on the lake + sky-ferry boat
  const dock = new THREE.Group(); dock.name = 'ferry-dock';
  dock.position.set(52, terrainHeight(52, 330) + 2.2, 330); dock.rotation.y = -0.5;
  for (let i = 0; i < 9; i++) dock.add(box(7, 0.7, 3.4, MAT.wood, 0, 0, i * 3.6));
  for (const sx of [-3, 3]) for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 6, 6), MAT.darkWood);
    post.position.set(sx, -2, i * 9); dock.add(post);
  }
  const boat = new THREE.Group(); boat.position.set(9, -0.6, 20); boat.rotation.y = 0.35;
  const hull = box(6, 2.6, 17, MAT.darkWood, 0, 0, 0); hull.scale.x = 1; boat.add(hull);
  boat.add(box(5, 2.4, 6, MAT.cream, 0, 2.4, -3));
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 15, 6), MAT.darkWood);
  mast.position.y = 8; boat.add(mast);
  const sailShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 11), new THREE.Vector2(6.5, 1.5)]);
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
    mat(0xfff4dc, { side: THREE.DoubleSide }));
  sail.position.set(0.3, 2.6, 0); sail.rotation.y = Math.PI / 2; boat.add(sail);
  dock.add(boat); scene.add(dock); ferryBoat = boat;
  // Windmill Heights
  const wm = tower(c.x - 78, c.y + 38, 30, 6.5, MAT.cream, MAT.redRoof);
  wm.name = 'windmill-heights';
  windmillBlades = new THREE.Group();
  windmillBlades.position.set(0, 27, 7.2);
  for (let i = 0; i < 4; i++) {
    const blade = box(2.6, 17, 0.35, mat(0xf7ecd2), 0, 8.5, 0);
    const holder = new THREE.Group(); holder.rotation.z = (i / 4) * Math.PI * 2;
    holder.add(blade); windmillBlades.add(holder);
  }
  wm.add(windmillBlades);
  // Gale-crystal lanterns + banners around the plaza
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = c.x + Math.cos(a) * 24, z = c.y + Math.sin(a) * 20;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 9, 6), MAT.darkWood);
    pole.position.set(x, terrainHeight(x, z) + 4.5, z); pole.castShadow = true; scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), MAT.crystal);
    lamp.scale.y = 1.8; lamp.position.set(x, terrainHeight(x, z) + 9.6, z); scene.add(lamp);
    bobbing.push({ obj: lamp, baseY: lamp.position.y, phase: i * 0.7, amp: 0.35, spin: 0.5 });
  }
  crystalCluster(c.x + 30, c.y - 34, 0.9);
  // Phase 3.1.1 village composition: stone plaza following the terrain,
  // market stalls, fences and crates so the start area feels inhabited.
  {
    const plazaGeo = new THREE.CircleGeometry(27, 44);
    plazaGeo.rotateX(-Math.PI / 2);
    const pp = plazaGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      pp.setY(i, terrainHeight(pp.getX(i), pp.getZ(i) + 282) + 0.32);
    }
    plazaGeo.computeVertexNormals();
    const plaza = new THREE.Mesh(plazaGeo, MAT.stone);
    plaza.position.set(0, 0, 282);
    plaza.receiveShadow = true;
    scene.add(plaza);
    const stall = (x: number, z: number, rotY: number, canopyColor: number) => {
      const st = new THREE.Group();
      st.position.set(x, terrainHeight(x, z), z); st.rotation.y = rotY;
      const timberSpecs: BoxSpec[] = [
        [0.45, 6.4, 0.45, -4.4, 3.2, -2.2], [0.45, 6.4, 0.45, 4.4, 3.2, -2.2],
        [0.45, 7.6, 0.45, -4.4, 3.8, 2.4], [0.45, 7.6, 0.45, 4.4, 3.8, 2.4],
        [9.6, 0.5, 5.4, 0, 3.1, 0], [9.6, 2.6, 0.4, 0, 1.5, 2.5],
      ];
      st.add(mergedBoxes(timberSpecs, MAT.darkWood));
      const stripes: BoxSpec[] = [];
      for (let i = 0; i < 5; i++) stripes.push([2.05, 0.28, 7.2, -4.1 + i * 2.05, 7.55, 0.1, 0.24]);
      st.add(mergedBoxes(stripes, mat(canopyColor, { roughness: 0.85 })));
      const goods = [0xff8a5c, 0xffd23f, 0x7dff9a, 0xe86a92];
      goods.forEach((col, i) => {
        const pile = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8),
          mat(col, { flatShading: true }));
        pile.scale.y = 0.62;
        pile.position.set(-3.3 + i * 2.2, 3.75, 0.6);
        pile.castShadow = true;
        st.add(pile);
      });
      st.add(box(2.2, 2.2, 2.2, MAT.wood, -5.8, 1.1, 1.6));
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.9, 2.5, 10), MAT.wood);
      barrel.position.set(5.9, 1.25, 1.2); barrel.castShadow = true; st.add(barrel);
      scene.add(st);
    };
    stall(19, 301, -0.5, 0x7a2e35);
    stall(-25, 303, 0.45, 0x5e2a3e);
    stall(27, 259, -2.2, 0xd9a441);
    // low fences guiding the plaza edge (gap left on the Peak path, north)
    const fenceSpecs: BoxSpec[] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.34) continue;
      const fx = Math.cos(a) * 30, fz = 282 + Math.sin(a) * 30;
      const fy = terrainHeight(fx, fz);
      fenceSpecs.push([0.42, 3.1, 0.42, fx, fy + 1.55, fz]);
      const a2 = ((i + 1) / 26) * Math.PI * 2;
      const gx = Math.cos(a2) * 30, gz = 282 + Math.sin(a2) * 30;
      const gy = terrainHeight(gx, gz);
      const mx = (fx + gx) / 2, mz = (fz + gz) / 2;
      const len = Math.hypot(gx - fx, gz - fz);
      const yaw = -Math.atan2(gz - fz, gx - fx);
      fenceSpecs.push([len, 0.34, 0.3, mx, (fy + gy) / 2 + 2.45, mz, 0, 0, yaw]);
      fenceSpecs.push([len, 0.3, 0.26, mx, (fy + gy) / 2 + 1.35, mz, 0, 0, yaw]);
    }
    scene.add(mergedBoxes(fenceSpecs, MAT.darkWood));
  }
  // arched bridge over the river on the Verdant path
  const bridge = new THREE.Group(); bridge.name = 'river-bridge';
  const bx = -78, bz = 222;
  bridge.position.set(bx, terrainHeight(bx, bz) + 4.5, bz); bridge.rotation.y = 0.85;
  for (let i = 0; i < 11; i++) {
    const t = i / 10 - 0.5;
    const plank = box(9, 0.7, 3.1, MAT.wood, 0, Math.cos(t * Math.PI) * 3.4, t * 34);
    plank.rotation.x = -Math.sin(t * Math.PI) * 0.42;
    bridge.add(plank);
  }
  for (const sx of [-4.4, 4.4]) for (let i = 0; i < 6; i++) {
    const t = i / 5 - 0.5;
    bridge.add(box(0.55, 4.6, 0.55, MAT.darkWood, sx, Math.cos(t * Math.PI) * 3.4 + 2.2, t * 34));
  }
  scene.add(bridge);
}

// ---------- other six regions (recognizable blockouts) ----------
{
  // Verdant Forest — canopy town platforms + Heartroot giant tree
  const c = REGION_POS.verdant_forest;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, d = rr(26, 48);
    const x = c.x + Math.cos(a) * d, z = c.y + Math.sin(a) * d;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 34, 8), MAT.trunk);
    trunk.position.set(x, terrainHeight(x, z) + 17, z); trunk.castShadow = true; scene.add(trunk);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 1.4, 10), MAT.wood);
    deck.position.set(x, terrainHeight(x, z) + 30, z); deck.castShadow = true; scene.add(deck);
    house(x, z, 0.8, mat(0xd8c49a), MAT.leaf, rand() * 3).position.y = terrainHeight(x, z) + 30.7;
    const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(13, 1), MAT.leafLight);
    canopy.position.set(x, terrainHeight(x, z) + 47, z); canopy.castShadow = true; scene.add(canopy);
  }
  const heart = new THREE.Mesh(new THREE.CylinderGeometry(7, 12, 62, 10), MAT.trunk);
  heart.position.set(c.x, terrainHeight(c.x, c.y) + 31, c.y); heart.castShadow = true; scene.add(heart);
  const heartTop = new THREE.Mesh(new THREE.IcosahedronGeometry(30, 1), MAT.leaf);
  heartTop.position.set(c.x, terrainHeight(c.x, c.y) + 78, c.y); heartTop.castShadow = true; scene.add(heartTop); heartCanopy = heartTop;
  crystalCluster(c.x + 18, c.y + 22, 1.1, mat(0x7dff9a, { emissive: 0x1f9e4d, emissiveIntensity: 1.1, flatShading: true }));

  // Frostpeak — glacier village + Veyr observatory dome
  const f = REGION_POS.frostpeak_mountains;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    house(f.x + Math.cos(a) * rr(30, 52), f.y + Math.sin(a) * rr(26, 44), rr(0.8, 1.05),
      mat(0xdfe9f2), MAT.snow, rand() * 3);
  }
  const obs = tower(f.x + 16, f.y - 20, 34, 10, MAT.stone, MAT.gold);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(11.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), MAT.gold);
  dome.position.y = 38; dome.castShadow = true; obs.add(dome);
  crystalCluster(f.x - 30, f.y + 28, 1, mat(0xaee9ff, { emissive: 0x3d9fd6, emissiveIntensity: 1.1, flatShading: true }));

  // Flame Gorge — lava floor, basalt spires, forge huts
  const g = REGION_POS.flame_gorge;
  const lava = new THREE.Mesh(new THREE.CircleGeometry(46, 28), MAT.lava);
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(g.x, terrainHeight(g.x, g.y) + 3.4, g.y);
  lava.name = 'lava-floor'; scene.add(lava); waterMeshes.push(lava);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, d = rr(48, 74);
    const x = g.x + Math.cos(a) * d, z = g.y + Math.sin(a) * d;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(rr(5, 9), rr(22, 44), 7), MAT.basalt);
    spire.position.set(x, terrainHeight(x, z) + 12, z);
    spire.rotation.z = rr(-0.16, 0.16); spire.castShadow = true; scene.add(spire);
  }
  for (let i = 0; i < 5; i++) {
    house(g.x + rr(-70, -48), g.y + rr(-36, 36), 0.9, mat(0x8d7460), MAT.basalt, rand() * 3);
  }
  const emberLight = new THREE.PointLight(0xff6a26, 42000, 300, 1.9);
  emberLight.position.set(g.x, terrainHeight(g.x, g.y) + 26, g.y); scene.add(emberLight);

  // Crystal Cavern — arch entrance into a crystal hill
  const v = REGION_POS.crystal_cavern;
  const arch = new THREE.Mesh(new THREE.TorusGeometry(20, 5.5, 10, 24, Math.PI), MAT.rock);
  arch.position.set(v.x - 26, terrainHeight(v.x - 26, v.y) + 2, v.y);
  arch.rotation.y = Math.PI / 2; arch.castShadow = true; arch.name = 'cavern-entrance'; scene.add(arch);
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(18, 24), mat(0x140f26, { roughness: 1 }));
  mouth.position.set(v.x - 24, terrainHeight(v.x - 24, v.y) + 15, v.y);
  mouth.rotation.y = -Math.PI / 2; scene.add(mouth);
  for (let i = 0; i < 9; i++) {
    crystalCluster(v.x + rr(-55, 55), v.y + rr(-55, 55), rr(0.9, 1.9),
      i % 2 ? MAT.crystalViolet : MAT.crystal);
  }
  const cavernLight = new THREE.PointLight(0x9a6bff, 30000, 260, 1.9);
  cavernLight.position.set(v.x, terrainHeight(v.x, v.y) + 30, v.y); scene.add(cavernLight);

  // Ancient Ruins — broken colonnade, stepped pyramid, fallen arch
  const r = REGION_POS.ancient_ruins;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, d = 42;
    const x = r.x + Math.cos(a) * d, z = r.y + Math.sin(a) * d;
    const hgt = i % 3 === 0 ? rr(9, 14) : rr(20, 30);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.6, hgt, 10), MAT.ruinStone);
    col.position.set(x, terrainHeight(x, z) + hgt / 2, z);
    col.rotation.z = i % 4 === 0 ? 0.09 : 0;
    col.castShadow = true; col.receiveShadow = true; scene.add(col);
    const capStone = box(8.4, 2.2, 8.4, MAT.ruinStone, x, terrainHeight(x, z) + hgt + 1, z);
    scene.add(capStone);
  }
  for (let i = 0; i < 4; i++) {
    const step = box(46 - i * 10, 5, 46 - i * 10, MAT.ruinStone, r.x, terrainHeight(r.x, r.y) + 2.5 + i * 5, r.y);
    step.rotation.y = Math.PI / 4; scene.add(step);
  }
  crystalCluster(r.x, r.y, 1.3, mat(0x554a7a, { emissive: 0x2c1e5e, emissiveIntensity: 0.9, flatShading: true }))
    ;
  scene.children[scene.children.length - 1].position.y += 22;

  // Shadow Citadel — dark fortress silhouette with violet windows
  const s = REGION_POS.shadow_citadel;
  const keep = box(44, 62, 40, MAT.shadowWall, s.x, terrainHeight(s.x, s.y) + 31, s.y);
  keep.name = 'shadow-citadel'; scene.add(keep);
  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(38, 30, 4), mat(0x1c1f2b, { flatShading: true }));
  keepRoof.position.set(s.x, terrainHeight(s.x, s.y) + 77, s.y);
  keepRoof.rotation.y = Math.PI / 4; keepRoof.castShadow = true; scene.add(keepRoof);
  for (const [dx, dz, h] of [[-30, -26, 78], [30, -26, 66], [-30, 26, 58], [30, 26, 86]] as const) {
    tower(s.x + dx, s.y + dz, h, 9, MAT.shadowWall, mat(0x1c1f2b, { flatShading: true }));
  }
  const gateGlow = box(10, 16, 1, mat(0xb98cff, { emissive: 0x7a3fe0, emissiveIntensity: 1.6 }),
    s.x, terrainHeight(s.x, s.y) + 8, s.y + 20.6);
  scene.add(gateGlow);
  crystalCluster(s.x + 52, s.y + 30, 1.2, MAT.crystalViolet);
}

// region labels from Phase 1 names
for (const [id, pos] of Object.entries(REGION_POS)) {
  label(regionName.get(id) ?? id, pos, id === 'skyreach_village' ? 52 : 66);
}
label('The Peak', new THREE.Vector2(0, 0), 392);

// ---------- floating particles (Resonite motes, pollen, embers) ----------
const PARTICLE_COUNT = LOW_END ? 450 : 900;
const particleGeo = new THREE.BufferGeometry();
const particlePos = new Float32Array(PARTICLE_COUNT * 3);
const particleCol = new Float32Array(PARTICLE_COUNT * 3);
const particleSeed = new Float32Array(PARTICLE_COUNT * 2);
const particleGround = new Float32Array(PARTICLE_COUNT); // precomputed: no per-frame terrain math
{
  const anchors = [new THREE.Vector2(0, 0), ...Object.values(REGION_POS)];
  const palette = [0xb98cff, 0x9a6bff, 0xffd98a, 0xd9a441, 0xe8b07a].map((c) => new THREE.Color(c));
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const a = anchors[i % anchors.length];
    const x = a.x + rr(-95, 95), z = a.y + rr(-95, 95);
    particlePos[i * 3] = x;
    particleGround[i] = terrainHeight(x, z);
    particlePos[i * 3 + 1] = particleGround[i] + rr(4, 70);
    particlePos[i * 3 + 2] = z;
    const col = palette[i % palette.length];
    particleCol[i * 3] = col.r; particleCol[i * 3 + 1] = col.g; particleCol[i * 3 + 2] = col.b;
    particleSeed[i * 2] = rr(1.2, 3.6);       // rise speed
    particleSeed[i * 2 + 1] = rand() * Math.PI * 2; // sway phase
  }
}
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
particleGeo.setAttribute('color', new THREE.BufferAttribute(particleCol, 3));
const moteCanvas = document.createElement('canvas'); moteCanvas.width = moteCanvas.height = 64;
{
  const c = moteCanvas.getContext('2d')!;
  const grad = c.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = grad; c.fillRect(0, 0, 64, 64);
}
const particles = new THREE.Points(particleGeo, new THREE.PointsMaterial({
  size: 3.1, map: new THREE.CanvasTexture(moteCanvas), vertexColors: true,
  transparent: true, opacity: 0.85, depthWrite: false,
  blending: THREE.AdditiveBlending, sizeAttenuation: true,
}));
particles.frustumCulled = false;
particles.name = 'resonite-motes';
scene.add(particles);

// ---------- birds circling the Peak (simple 3D wings, flapping) ----------
interface Bird { group: THREE.Group; left: THREE.Mesh; right: THREE.Mesh; radius: number; height: number; speed: number; phase: number }
const birds: Bird[] = [];
{
  const birdMat = mat(0x2c2438, { side: THREE.DoubleSide, flatShading: true });
  const wingGeo = new THREE.ConeGeometry(1.1, 6.5, 4);
  wingGeo.rotateZ(Math.PI / 2); wingGeo.scale(1, 0.16, 0.55);
  for (let i = 0; i < (LOW_END ? 6 : 10); i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.6, 6), birdMat);
    body.rotation.x = Math.PI / 2; group.add(body);
    const left = new THREE.Mesh(wingGeo, birdMat); left.position.x = -3.2; group.add(left);
    const right = new THREE.Mesh(wingGeo, birdMat); right.position.x = 3.2; right.rotation.y = Math.PI; group.add(right);
    scene.add(group);
    birds.push({ group, left, right, radius: rr(175, 285), height: rr(238, 305), speed: rr(0.045, 0.075), phase: rand() * Math.PI * 2 });
  }
}

// ---------- waving flags (village plaza, ruins, citadel gate) ----------
interface Flag { mesh: THREE.Mesh; base: Float32Array; phase: number }
const flags: Flag[] = [];
function addFlag(x: number, z: number, color: number, poleH = 15): void {
  const y = terrainHeight(x, z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, poleH, 6), MAT.darkWood);
  pole.position.set(x, y + poleH / 2, z); pole.castShadow = true; scene.add(pole);
  const geo = new THREE.PlaneGeometry(7.5, 4.2, 10, 3);
  geo.translate(3.75, 0, 0);
  const flag = new THREE.Mesh(geo, mat(color, { side: THREE.DoubleSide, roughness: 0.85 }));
  flag.position.set(x, y + poleH - 2.6, z);
  flag.castShadow = true;
  scene.add(flag);
  flags.push({ mesh: flag, base: Float32Array.from(geo.attributes.position.array), phase: rand() * 6 });
}
addFlag(REGION_POS.skyreach_village.x + 10, REGION_POS.skyreach_village.y - 12, 0x6e2436, 19);
addFlag(REGION_POS.skyreach_village.x - 20, REGION_POS.skyreach_village.y + 16, 0xd9a441, 17);
addFlag(REGION_POS.ancient_ruins.x + 30, REGION_POS.ancient_ruins.y + 30, 0xd9a441, 18);
addFlag(REGION_POS.shadow_citadel.x, REGION_POS.shadow_citadel.y + 34, 0x6d3fd4, 20);
addFlag(REGION_POS.verdant_forest.x + 14, REGION_POS.verdant_forest.y - 18, 0x245c38, 17);


// ---------- Phase 2.1 animation systems ----------
// Central registry: every new system registers one delta-time update.
// Entries may declare a centre + radius; updates are skipped while both
// camera and orbit target are far away (visibility-based culling), and
// nothing allocates per frame.
interface Animator {
  update: (dt: number, t: number, wind: number) => void;
  center?: THREE.Vector2;
  radius?: number;
}
const animators: Animator[] = [];
const moteTexture = (particles.material as THREE.PointsMaterial).map ?? undefined;

// Region particle fields: snow, embers, dark motes, pollen, sparkles.
function regionParticles(center: THREE.Vector2, count: number, color: number,
  opts: { rise?: number; fall?: number; spread?: number; height?: number; size?: number; opacity?: number; additive?: boolean } = {}): void {
  const spread = opts.spread ?? 85, height = opts.height ?? 64;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const ground = new Float32Array(count);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = center.x + rr(-spread, spread), z = center.y + rr(-spread, spread);
    ground[i] = terrainHeight(x, z);
    pos[i * 3] = x; pos[i * 3 + 1] = ground[i] + rand() * height; pos[i * 3 + 2] = z;
    phase[i] = rand() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: opts.size ?? 2.6, map: moteTexture, color, transparent: true,
    opacity: opts.opacity ?? 0.8, depthWrite: false, sizeAttenuation: true,
    blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  scene.add(points);
  const vel = (opts.rise ?? 0) - (opts.fall ?? 0);
  animators.push({
    center, radius: 620,
    update: (dt, t, wind) => {
      const attr = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        let y = attr.getY(i) + vel * dt * (0.7 + 0.3 * Math.sin(phase[i]));
        if (y > ground[i] + height) y = ground[i] + 2;
        if (y < ground[i] + 1) y = ground[i] + height;
        attr.setY(i, y);
        attr.setX(i, attr.getX(i) + Math.sin(t * 0.9 + phase[i]) * dt * (1.4 + wind * 2.2));
      }
      attr.needsUpdate = true;
      (points.material as THREE.PointsMaterial).opacity =
        (opts.opacity ?? 0.8) * (0.82 + 0.18 * Math.sin(t * 2.1 + center.x));
    },
  });
}
const half = (n: number) => (LOW_END ? Math.floor(n / 2) : n);
regionParticles(REGION_POS.frostpeak_mountains, half(520), 0xffffff, { fall: 7, size: 2.2, opacity: 0.9, additive: false, height: 85 });
regionParticles(REGION_POS.flame_gorge, half(340), 0xff8a3c, { rise: 9, size: 2.8, opacity: 0.9, spread: 62 });
regionParticles(REGION_POS.shadow_citadel, half(300), 0x8a6bff, { rise: 2.2, size: 3.2, opacity: 0.55, height: 80 });
regionParticles(REGION_POS.verdant_forest, half(360), 0xcff7a8, { rise: 2.6, size: 2.3, opacity: 0.7 });
regionParticles(REGION_POS.crystal_cavern, half(380), 0x9fe8ff, { rise: 3.4, size: 2.7, opacity: 0.85 });
regionParticles(REGION_POS.ancient_ruins, half(260), 0xffd98a, { rise: 3, size: 2.5, opacity: 0.75 });
regionParticles(REGION_POS.skyreach_village, half(220), 0xffc7dd, { fall: 2.4, size: 2.2, opacity: 0.65, additive: false });

// The five Key Shards — hero crystals, larger and gold-ringed so they read
// as story-important. Arin's Prism is separate (below) and NOT a Key Shard.
interface Shard { group: THREE.Group; baseY: number; phase: number; speed: number; ring: THREE.Mesh }
const keyShards: Shard[] = [];
function keyShard(x: number, z: number, color: number, emissive: number, lift = 16): void {
  const group = new THREE.Group();
  const baseY = terrainHeight(x, z) + lift;
  group.position.set(x, baseY, z);
  const shardMat = mat(color, { emissive, emissiveIntensity: 1.5, roughness: 0.15, flatShading: true });
  pulseMats.add(shardMat);
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(4.6, 0), shardMat);
  body.scale.set(0.72, 2.5, 0.72); body.castShadow = true; group.add(body);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.55, 8, 40), MAT.gold);
  ring.rotation.x = Math.PI / 2.35; group.add(ring);
  scene.add(group);
  keyShards.push({ group, baseY, phase: rand() * Math.PI * 2, speed: rr(0.5, 0.85), ring });
}
keyShard(REGION_POS.skyreach_village.x + 34, REGION_POS.skyreach_village.y - 40, 0x9fe8ff, 0x1b9ec4);   // Gale, Ch.1
keyShard(REGION_POS.verdant_forest.x - 20, REGION_POS.verdant_forest.y + 26, 0x7dff9a, 0x1f9e4d);     // Verdant, Ch.2
keyShard(REGION_POS.frostpeak_mountains.x + 34, REGION_POS.frostpeak_mountains.y + 18, 0xaee9ff, 0x3d9fd6); // Frost, Ch.3
keyShard(REGION_POS.flame_gorge.x - 38, REGION_POS.flame_gorge.y - 20, 0xffa04d, 0xd65400);           // Ember, Ch.4
keyShard(REGION_POS.ancient_ruins.x + 24, REGION_POS.ancient_ruins.y - 24, 0x8a6bff, 0x4a2ca0);        // Umbral, Ch.5
// Arin's Prism — personal shard above the Vale Workshop, hue-cycling,
// deliberately smaller and ringless so it never reads as a sixth Key Shard.
const prismMat = mat(0xffffff, { emissive: 0xff9ad5, emissiveIntensity: 1.4, roughness: 0.1, flatShading: true });
const prism = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), prismMat);
prism.scale.set(0.7, 2.3, 0.7);
prism.name = 'arins-prism-shard';
const prismBaseY = terrainHeight(REGION_POS.skyreach_village.x - 14, REGION_POS.skyreach_village.y + 6) + 24;
prism.position.set(REGION_POS.skyreach_village.x - 14, prismBaseY, REGION_POS.skyreach_village.y + 6);
scene.add(prism);
animators.push({
  center: REGION_POS.skyreach_village, radius: 620,
  update: (dt, t) => {
    prism.position.y = prismBaseY + Math.sin(t * 1.7) * 1.1;
    prism.rotation.y += dt * 1.15;
    prismMat.emissive.setHSL((t * 0.06) % 1, 0.75, 0.62);
    prismMat.color.setHSL((t * 0.06 + 0.5) % 1, 0.55, 0.85);
  },
});
animators.push({
  update: (dt, t) => {
    for (const s of keyShards) {
      s.group.position.y = s.baseY + Math.sin(t * 1.05 + s.phase) * 1.7;
      s.group.rotation.y += dt * s.speed;
      s.ring.rotation.z += dt * s.speed * 0.7;
    }
  },
});

// Peak energy: pulses rising along the spire + particles orbiting it.
{
  const pulseMat = new THREE.MeshBasicMaterial({ color: 0x9fefff, transparent: true, opacity: 0.5, depthWrite: false });
  const pulses: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(16, 0.7, 8, 44), pulseMat.clone());
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 268 + i * 26;
    scene.add(ring); pulses.push(ring);
  }
  const orbitGeo = new THREE.BufferGeometry();
  const orbitPos = new Float32Array(half(240) * 3);
  for (let i = 0; i < orbitPos.length / 3; i++) {
    const a = rand() * Math.PI * 2, r = rr(24, 62);
    orbitPos[i * 3] = Math.cos(a) * r;
    orbitPos[i * 3 + 1] = rr(245, 345);
    orbitPos[i * 3 + 2] = Math.sin(a) * r;
  }
  orbitGeo.setAttribute('position', new THREE.BufferAttribute(orbitPos, 3));
  const orbit = new THREE.Points(orbitGeo, new THREE.PointsMaterial({
    size: 3, map: moteTexture, color: 0x9fefff, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  orbit.frustumCulled = false;
  scene.add(orbit);
  animators.push({
    update: (dt, t) => {
      pulses.forEach((ring, i) => {
        const k = ((t * 0.14 + i / 3) % 1);
        ring.position.y = 262 + k * 78;
        const sc = 1 - k * 0.55;
        ring.scale.set(sc, sc, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
      });
      orbit.rotation.y += dt * 0.16;
      orbit.position.y = Math.sin(t * 0.7) * 3;
    },
  });
}

// Waterfall mist + lake ripple rings.
{
  const mistCount = half(90);
  const mistGeo = new THREE.BufferGeometry();
  const mistPos = new Float32Array(mistCount * 3);
  const mistBase = new THREE.Vector3(-222, terrainHeight(-222, -38) + 2, -38);
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = mistBase.x + rr(-8, 8);
    mistPos[i * 3 + 1] = mistBase.y + rand() * 13;
    mistPos[i * 3 + 2] = mistBase.z + rr(-8, 8);
  }
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mist = new THREE.Points(mistGeo, new THREE.PointsMaterial({
    size: 7, map: moteTexture, color: 0xeaf7ff, transparent: true, opacity: 0.32,
    depthWrite: false, sizeAttenuation: true,
  }));
  mist.frustumCulled = false;
  scene.add(mist);
  const ripples: THREE.Mesh[] = [];
  const lakeY = terrainHeight(95, 345) + 2.7;
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 36),
      new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(95 + rr(-30, 30), lakeY, 345 + rr(-30, 30));
    scene.add(ring); ripples.push(ring);
  }
  animators.push({
    center: new THREE.Vector2(95, 345), radius: 700,
    update: (dt, t) => {
      const attr = mistGeo.attributes.position;
      for (let i = 0; i < mistCount; i++) {
        let y = attr.getY(i) + dt * 2.6;
        if (y > mistBase.y + 15) y = mistBase.y;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
      ripples.forEach((ring, i) => {
        const k = ((t * 0.16 + i / ripples.length) % 1);
        const sc = 3 + k * 17;
        ring.scale.set(sc, sc, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - k);
      });
    },
  });
}

// Ancient rune rings over the Ruins pyramid + village chimney smoke.
{
  const r = REGION_POS.ancient_ruins;
  const runeMat = mat(0xffd98a, { emissive: 0xc78f1e, emissiveIntensity: 1.2, flatShading: true });
  pulseMats.add(runeMat);
  const runes: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(19 - i * 6, 0.5, 8, 48), runeMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(r.x, terrainHeight(r.x, r.y) + 34 + i * 7, r.y);
    scene.add(ring); runes.push(ring);
  }
  animators.push({
    center: r, radius: 700,
    update: (dt, t) => {
      runes.forEach((ring, i) => {
        ring.rotation.z += dt * (i ? -0.22 : 0.16);
        ring.position.y = terrainHeight(r.x, r.y) + 34 + i * 7 + Math.sin(t * 0.9 + i * 2) * 1.4;
      });
    },
  });
  const smokeCount = half(70);
  const smokeGeo = new THREE.BufferGeometry();
  const smokePos = new Float32Array(smokeCount * 3);
  const chimneys = [
    new THREE.Vector2(REGION_POS.skyreach_village.x - 8, REGION_POS.skyreach_village.y + 2),
    new THREE.Vector2(REGION_POS.skyreach_village.x + 22, REGION_POS.skyreach_village.y + 18),
    new THREE.Vector2(REGION_POS.skyreach_village.x - 30, REGION_POS.skyreach_village.y - 14),
  ];
  for (let i = 0; i < smokeCount; i++) {
    const c = chimneys[i % chimneys.length];
    smokePos[i * 3] = c.x + rr(-1.5, 1.5);
    smokePos[i * 3 + 1] = terrainHeight(c.x, c.y) + 14 + rand() * 17;
    smokePos[i * 3 + 2] = c.y + rr(-1.5, 1.5);
  }
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
    size: 5.5, map: moteTexture, color: 0xf2f2f2, transparent: true, opacity: 0.3,
    depthWrite: false, sizeAttenuation: true,
  }));
  smoke.frustumCulled = false;
  scene.add(smoke);
  animators.push({
    center: REGION_POS.skyreach_village, radius: 700,
    update: (dt, t, wind) => {
      const attr = smokeGeo.attributes.position;
      for (let i = 0; i < smokeCount; i++) {
        const c = chimneys[i % chimneys.length];
        let y = attr.getY(i) + dt * 3.1;
        if (y > terrainHeight(c.x, c.y) + 33) { y = terrainHeight(c.x, c.y) + 14; attr.setX(i, c.x); }
        attr.setY(i, y);
        attr.setX(i, attr.getX(i) + dt * wind * 2.4); // smoke drifts with the wind
        void t;
      }
      attr.needsUpdate = true;
    },
  });
}


// ---------- Phase 3.1: Arin Vale player foundation ----------
// Solid village obstacles as circle colliders (houses, workshop, lanterns,
// windmill, crystal cluster, flags, dock). Trees/rocks are instanced
// scatter and intentionally not collided in this foundation phase.
const villageColliders: CircleCollider[] = [];
{
  const c = REGION_POS.skyreach_village;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 1.5 + Math.PI * 0.72;
    const d = i % 2 === 0 ? 34 : 52;
    villageColliders.push({ x: c.x + Math.cos(a) * d, z: c.y + Math.sin(a) * d * 0.82, radius: 8.2 });
  }
  villageColliders.push(
    { x: c.x - 14, z: c.y + 6, radius: 10.5 },   // Vale Workshop
    { x: c.x - 78, z: c.y + 38, radius: 7.5 },   // Windmill Heights tower
    { x: c.x + 30, z: c.y - 34, radius: 5.5 },   // crystal cluster
    { x: c.x + 10, z: c.y - 12, radius: 0.9 },   // flags
    { x: c.x - 20, z: c.y + 16, radius: 0.9 },
    { x: 52, z: 330, radius: 6 },                // Ferry Dock
    { x: 19, z: 301, radius: 6 }, { x: -25, z: 303, radius: 6 },
    { x: 27, z: 259, radius: 6 },                // market stalls
  );
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    villageColliders.push({ x: c.x + Math.cos(a) * 24, z: c.y + Math.sin(a) * 20, radius: 1.0 });
  }
}
const player = new PlayerController({
  spawn: new THREE.Vector3(-4, 0, 290), // Skyreach plaza, south of Vale Workshop
  spawnFacing: Math.PI,                 // face the Peak (-Z)
  groundHeight: terrainHeight,
  colliders: villageColliders,
  worldRadius: 455,
});
scene.add(player.object);
const touchControls = new TouchControls();
const followCamera = new FollowCamera(camera, controls);
followCamera.setOccluders(
  [...villageColliders.map((c) => ({ x: c.x, z: c.z, radius: c.radius, height: 16 })),
   ...treeOccluders],
  terrainHeight);
let playMode = true;
let adventure: AdventureGame | null = null;
let cinematic = false;
let tourIndex = 0;
let tourTimer = 0;
let lastInteract = performance.now();
function setPlayMode(): void {
  playMode = true;
  cinematic = false;
  flight = null;
  controls.autoRotate = false;
  controls.enablePan = false;
  controls.minDistance = 10;
  controls.maxDistance = 60;
  controls.maxPolarAngle = 1.42;
  touchControls.setEnabled(true);
  adventure?.setMode(true);
  followCamera.snapTo(player);
}
function setWorldMode(): void {
  if (!playMode) return;
  playMode = false;
  adventure?.setMode(false);
  touchControls.setEnabled(false);
  followCamera.clearObstruction();
  controls.enablePan = true;
  controls.minDistance = 35;
  controls.maxDistance = 950;
  controls.maxPolarAngle = Math.PI * 0.495;
  lastInteract = performance.now();
}

// ---------- region navigation (camera fly-to) ----------
interface Flight { t: number; duration: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromC: THREE.Vector3; toC: THREE.Vector3 }
let flight: Flight | null = null;
function flyTo(target: THREE.Vector3, distance = 190, height = 105, duration = 1.9): void {
  const dir = camera.position.clone().sub(controls.target).setY(0).normalize();
  if (dir.lengthSq() < 0.01) dir.set(0.4, 0, 1).normalize();
  flight = {
    t: 0, duration,
    fromT: controls.target.clone(), toT: target.clone(),
    fromC: camera.position.clone(),
    toC: target.clone().add(dir.multiplyScalar(distance)).add(new THREE.Vector3(0, height, 0)),
  };
}
{
  const nav = document.getElementById('regions')!;
  const addButton = (text: string, target: THREE.Vector3, dist?: number, height?: number) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', () => {
      nav.querySelectorAll('button').forEach((el) => el.classList.remove('active'));
      b.classList.add('active');
      setWorldMode();
      flyTo(target, dist, height);
    });
    nav.appendChild(b);
    return b;
  };
  const playBtn = document.createElement('button');
  playBtn.textContent = '▶ Play as Arin';
  playBtn.classList.add('active');
  playBtn.addEventListener('click', () => {
    nav.querySelectorAll('button').forEach((el) => el.classList.remove('active'));
    playBtn.classList.add('active');
    setPlayMode();
  });
  nav.appendChild(playBtn);
  addButton('⛰ The Peak', new THREE.Vector3(0, 150, 0), 430, 190);
  for (const [id, pos] of Object.entries(REGION_POS)) {
    addButton(regionName.get(id) ?? id,
      new THREE.Vector3(pos.x, terrainHeight(pos.x, pos.y) + 18, pos.y), 185, 100);
  }
  addButton('🌍 Whole World', new THREE.Vector3(0, 40, 0), 780, 520);
  const cine = document.createElement('button');
  cine.textContent = '🎬 Cinematic';
  cine.addEventListener('click', () => {
    setWorldMode();
    cinematic = !cinematic;
    cine.classList.toggle('active', cinematic);
    if (cinematic && !playMode) { tourIndex = 0; tourTimer = 99; }
  });
  nav.appendChild(cine);
}
// Cinematic tour: Peak -> each region in story order, smooth fly-to + drift.
const TOUR: Array<{ target: THREE.Vector3; dist: number; height: number }> = [
  { target: new THREE.Vector3(0, 150, 0), dist: 430, height: 190 },
  ...Object.values(REGION_POS).map((pos) => ({
    target: new THREE.Vector3(pos.x, terrainHeight(pos.x, pos.y) + 18, pos.y), dist: 200, height: 105,
  })),
];
renderer.domElement.addEventListener('pointerdown', () => {
  lastInteract = performance.now();
  controls.autoRotate = false;
  if (cinematic && !playMode) {
    cinematic = false;
    document.querySelectorAll('#regions button').forEach((el) => {
      if (el.textContent?.includes('Cinematic')) el.classList.remove('active');
    });
  }
});
renderer.domElement.addEventListener('wheel', () => { lastInteract = performance.now(); controls.autoRotate = false; }, { passive: true });
// Phase 3.1 opening: Arin in Skyreach, Peak ahead; all-skills menu on top.
followCamera.snapTo(player);
const clock = new THREE.Clock();
adventure = new AdventureGame({
  scene, camera, player, touch: touchControls, groundHeight: terrainHeight,
  colliders: villageColliders, regions: REGION_POS, regionNames: regionName,
  lowEnd: LOW_END,
  onPlay: () => setPlayMode(),
  onExplore: () => { setWorldMode(); flyTo(new THREE.Vector3(0, 40, 0), 780, 520, 2.2); },
  onQuality: (mode) => {
    if (mode === 'low') { renderer.setPixelRatio(1); sun.castShadow = false; }
    else { renderer.setPixelRatio(Math.min(window.devicePixelRatio, mode === 'high' ? 2 : PIXEL_CAP)); sun.castShadow = true; }
  },
});
touchControls.setEnabled(false); // menu first: loading -> home -> play/explore
// Deterministic test hooks (develop-web-game skill): state + fixed stepping.
(window as unknown as { render_game_to_text(): string }).render_game_to_text = () => adventure?.renderText() ?? '{}';
(window as unknown as { advanceTime(ms: number): void }).advanceTime = (ms: number) => {
  const steps = Math.min(600, Math.max(0, Math.round(ms / (1000 / 60))));
  for (let i = 0; i < steps; i++) {
    if (playMode && adventure?.started && !adventure.paused) player.update(1 / 60, touchControls, camera);
    adventure?.update(1 / 60, clock.elapsedTime + i / 60, playMode);
  }
};

// ---------- resize / animate ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = window.innerHeight > window.innerWidth ? 62 : 50;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_CAP));
});

let frames = 0;
let simAccumulator = 0;
let fpsWindow = 0;
let fpsCount = 0;
function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (playMode && !adventure?.started) player.update(dt, touchControls, camera); // idle behind menu
  if (playMode) {
    // Jolt-style fixed 60 Hz simulation; rendering/camera stay variable-rate.
    simAccumulator = Math.min(simAccumulator + dt, 0.12);
    while (simAccumulator >= 1 / 60) {
      if (adventure?.started && !adventure.paused) player.update(1 / 60, touchControls, camera);
      adventure?.update(1 / 60, t, true);
      simAccumulator -= 1 / 60;
    }
    followCamera.update(dt, player);
  } else {
    adventure?.update(dt, t, false);
  }
  if (flight && !playMode) {
    flight.t = Math.min(1, flight.t + dt / flight.duration);
    const e = 1 - Math.pow(1 - flight.t, 3);
    controls.target.lerpVectors(flight.fromT, flight.toT, e);
    camera.position.lerpVectors(flight.fromC, flight.toC, e);
    if (flight.t >= 1) flight = null;
  }
  // cinematic tour + idle auto-rotate
  if (cinematic && !playMode) {
    tourTimer += dt;
    if (tourTimer > 6 && !flight) {
      tourTimer = 0;
      const stop = TOUR[tourIndex % TOUR.length];
      tourIndex++;
      flyTo(stop.target, stop.dist, stop.height, 3.2);
    }
    controls.autoRotate = !flight;
  } else if (!playMode && !flight && performance.now() - lastInteract > 9000) {
    controls.autoRotate = true;
  }
  // global gusting wind: slow swells + small ripples, shared by plants,
  // flags, smoke, clouds and the windmill so the world breathes together
  const wind = THREE.MathUtils.clamp(
    0.85 + 0.38 * Math.sin(t * 0.35) + 0.22 * Math.sin(t * 0.9 + 1.7) + 0.1 * Math.sin(t * 2.3), 0.35, 1.45);
  for (const sh of windShaders) { sh.uniforms.uTime.value = t; sh.uniforms.uWind.value = wind; }
  // Phase 2.1 systems (visibility-culled by distance to camera/target)
  for (const a of animators) {
    if (a.center && a.radius) {
      const dCam = Math.hypot(camera.position.x - a.center.x, camera.position.z - a.center.y);
      const dTgt = Math.hypot(controls.target.x - a.center.x, controls.target.z - a.center.y);
      if (dCam > a.radius && dTgt > a.radius * 0.75) continue;
    }
    a.update(dt, t, wind);
  }
  // flowing water + lava creep
  waterTex.offset.y -= dt * 0.22;
  waterTex.offset.x = Math.sin(t * 0.18) * 0.03;
  fallsTex.offset.y -= dt * 1.5;
  lavaTex.offset.y -= dt * 0.02;
  // Resonite crystals: glow pulse + gentle bob/spin
  [...pulseMats].forEach((m, i) => { m.emissiveIntensity = 1.05 + Math.sin(t * 2 + i * 1.7) * 0.45; });
  for (const c of crystalGroups) {
    c.obj.position.y = c.baseY + Math.sin(t * 1.15 + c.phase) * c.amp;
    c.obj.rotation.y = Math.sin(t * c.spin + c.phase) * 0.16;
  }
  for (const b of bobbing) {
    b.obj.position.y = b.baseY + Math.sin(t * 1.6 + b.phase) * b.amp;
    b.obj.rotation.y += dt * b.spin;
  }
  // ferry boat bobbing on the lake, Heartroot canopy breathing
  if (ferryBoat) {
    ferryBoat.position.y = -0.6 + Math.sin(t * 1.25) * 0.32;
    ferryBoat.rotation.z = Math.sin(t * 0.9) * 0.035;
    ferryBoat.rotation.x = Math.cos(t * 1.1) * 0.02;
  }
  if (heartCanopy) {
    const breathe = 1 + Math.sin(t * 0.8) * 0.018;
    heartCanopy.scale.set(breathe, 1 + Math.sin(t * 0.8 + 0.6) * 0.014, breathe);
    heartCanopy.rotation.y = Math.sin(t * 0.22) * 0.05;
  }
  // floating motes drift upward and wrap
  {
    const pos = particleGeo.attributes.position;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      let y = pos.getY(i) + particleSeed[i * 2] * dt;
      const x = pos.getX(i), z = pos.getZ(i);
      if (y > particleGround[i] + 82) y = particleGround[i] + 3;
      pos.setY(i, y);
      pos.setX(i, x + Math.sin(t * 0.7 + particleSeed[i * 2 + 1]) * dt * 1.6);
    }
    pos.needsUpdate = true;
  }
  // birds around the Peak
  for (const bird of birds) {
    const a = bird.phase + t * bird.speed;
    bird.group.position.set(Math.cos(a) * bird.radius, bird.height + Math.sin(t * 0.9 + bird.phase) * 7, Math.sin(a) * bird.radius);
    bird.group.rotation.y = -a;
    const flap = Math.sin(t * 9 + bird.phase * 4) * 0.65;
    bird.left.rotation.z = flap;
    bird.right.rotation.z = flap;
  }
  // flags ripple in the wind
  for (const flag of flags) {
    const pos = flag.mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = flag.base[i * 3];
      pos.setZ(i, Math.sin(bx * 0.85 - t * (4 + wind * 3.5) + flag.phase) * 0.34 * (0.55 + wind * 0.55) * (bx / 7.5));
    }
    pos.needsUpdate = true;
    flag.mesh.rotation.y = Math.sin(t * 0.5 + flag.phase) * 0.35;
  }
  windmillBlades.rotation.z += dt * (0.45 + wind * 0.75); // wind-driven
  peakRings.forEach((ring, i) => { ring.rotation.z += dt * (0.12 + i * 0.05) * (i % 2 ? -1 : 1); });
  peakGlow.intensity = 90000 + Math.sin(t * 1.6) * 16000;
  clouds.children.forEach((cloud) => {
    cloud.position.x += dt * (cloud.userData.speed as number) * (0.7 + wind * 0.5);
    if (cloud.position.x > 720) cloud.position.x = -720;
  });
  waterMeshes.forEach((w, i) => {
    const m = w.material as THREE.MeshStandardMaterial;
    if (w.name === 'lava-floor') m.emissiveIntensity = 1.55 + Math.sin(t * 2.2) * 0.35;
    else m.opacity = 0.78 + Math.sin(t * 1.4 + i) * 0.06;
  });
  // keep the orbit target inside the world and the camera above terrain
  const tgtR = Math.hypot(controls.target.x, controls.target.z);
  if (tgtR > 520) { controls.target.x *= 520 / tgtR; controls.target.z *= 520 / tgtR; }
  controls.target.y = THREE.MathUtils.clamp(controls.target.y, 4, 270);
  controls.update();
  if (playMode) followCamera.applyObstruction(dt); // pull in front of trees/houses
  const minCamY = terrainHeight(camera.position.x, camera.position.z) + (playMode ? 3.2 : 7);
  if (camera.position.y < minCamY) camera.position.y = minCamY;
  if (document.body.dataset.playerState !== player.state) {
    document.body.dataset.playerState = player.state;
  }
  renderer.render(scene, camera);
  // adaptive quality: step pixel ratio down if a low-end phone struggles
  fpsWindow += dt; fpsCount++;
  if (fpsWindow >= 4) {
    const fps = fpsCount / fpsWindow;
    const current = renderer.getPixelRatio();
    if (fps < 28 && current > 1) renderer.setPixelRatio(Math.max(1, current - 0.25));
    else if (fps < 22 && sun.castShadow) sun.castShadow = false;      // shed shadows next
    else if (fps < 18 && particles.visible) particles.visible = false; // then motes
    fpsWindow = 0; fpsCount = 0;
  }
  if (++frames === 3) {
    document.getElementById('loading')?.classList.add('done');
    document.body.dataset.worldReady = 'true';
    document.body.dataset.regionCount = String(Object.keys(REGION_POS).length);
    document.body.dataset.animationReady = 'true';
    document.body.dataset.animationPhase = '2.1';
    document.body.dataset.visualPhase = 'all-skills';
    document.body.dataset.playerStyle = 'pixel-sprite';
    document.body.dataset.keyShardCount = String(keyShards.length);
    document.body.dataset.particleCount = String(PARTICLE_COUNT);
    document.body.dataset.playerReady = 'true';
    document.body.dataset.playerName = 'Arin Vale';
    console.info('[Peak Adventure] Auralis rendered: 7 regions + the Peak.');
  }
}
animate();
