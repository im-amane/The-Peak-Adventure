import * as THREE from 'three';

/**
 * Arin Vale — mage-style articulated 3D character.
 *
 * Visual direction (user-approved reference style, original design):
 * silver-lavender messy hair, deep maroon cape with gold stars and a
 * jagged flowing hem, earthy tunic, brown boots, and a wooden staff
 * whose curled top holds Arin's violet Prism shard. Still a temporary
 * articulated placeholder built from primitives (no external model
 * asset in the repo yet) — NOT a finished sculpted model, NOT a flat
 * sprite / capsule. The rig (named joint groups) is the stable
 * interface the animation system drives, so a future GLTF model can
 * replace the meshes without changing movement code.
 * Asset pipeline: docs/character-asset-pipeline.md.
 */
export const CHARACTER_ASSET_SPEC = {
  heightUnits: 5.4,
  origin: 'ground level between feet, faces +Z at rotation 0',
  joints: ['hips', 'torso', 'head', 'upperArmL', 'forearmL', 'upperArmR',
    'forearmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
    'cape', 'staff', 'prism'],
} as const;

export interface ArinRig {
  root: THREE.Group;          // at ground level, faces +Z at rotation 0
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  upperArmL: THREE.Group; forearmL: THREE.Group;
  upperArmR: THREE.Group; forearmR: THREE.Group;
  thighL: THREE.Group; shinL: THREE.Group; footL: THREE.Group;
  thighR: THREE.Group; shinR: THREE.Group; footR: THREE.Group;
  /** Maroon star cape (animated sway/flare). Kept under the old
   *  scarfTail name too so existing animation code paths stay valid. */
  cape: THREE.Group;
  scarfTail: THREE.Group;
  staff: THREE.Group;
  prism: THREE.Mesh;
  prismHalo: THREE.Mesh;
  /** Staff-local Y the Prism floats at (animator bobs around it). */
  prismBaseY: number;
}

const std = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, ...opts });

const SKIN = std(0xf2c49b, { roughness: 0.65 });
const HAIR = std(0xcfc9e6, { roughness: 0.6, flatShading: true });        // silver-lavender
const HAIR_LIGHT = std(0xf2eefc, { roughness: 0.55, flatShading: true });
const HAIR_SHADE = std(0x9a92c4, { roughness: 0.65, flatShading: true });
const CAPE = std(0x6e2436, { roughness: 0.92, side: THREE.DoubleSide });  // deep maroon
const CAPE_DARK = std(0x4a1626, { roughness: 0.95, side: THREE.DoubleSide });
const TUNIC = std(0x66503a, { roughness: 0.88 });                          // earthy mage tunic
const TUNIC_DARK = std(0x46332a, { roughness: 0.9 });
const SLEEVE = std(0x5e2033, { roughness: 0.9 });                          // maroon sleeves
const SHIRT = std(0xe8dcc0);
const PANTS = std(0x4a3b33, { roughness: 0.9 });
const BOOT = std(0x5d3c20, { roughness: 0.78 });
const LEATHER = std(0x7a4e2c);
const GOLD = std(0xd9a441, { metalness: 0.5, roughness: 0.38, emissive: 0x4a2c00, emissiveIntensity: 0.35 });
const DARK = std(0x241c2e, { roughness: 0.55 });
const EYE = std(0x6d3fd4, { roughness: 0.25, emissive: 0x3d1e8a, emissiveIntensity: 0.9 });
const BLUSH = std(0xf0a08a, { roughness: 0.9 });
const STAFF_WOOD = std(0x6b4423, { roughness: 0.8 });

function mesh(geo: THREE.BufferGeometry, material: THREE.Material,
  x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = false;
  return m;
}
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) =>
  mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
const ball = (r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const b = mesh(new THREE.SphereGeometry(r, 14, 11), m, x, y, z);
  b.scale.set(sx, sy, sz);
  return b;
};
const limb = (rTop: number, rBottom: number, len: number, m: THREE.Material) =>
  mesh(new THREE.CylinderGeometry(rTop, rBottom, len, 10), m, 0, -len / 2, 0);

/** Flat 5-point star (gold cape stars / brooch), facing +Z. */
function star(r: number, material: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const m = mesh(new THREE.ShapeGeometry(shape), material);
  m.castShadow = false;
  return m;
}

/** Cape panel: trapezoid widening downward with a jagged hem,
 *  hanging from y=0 to y=-len in its local space. */
function capePanel(wTop: number, wBot: number, len: number, material: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-wTop / 2, 0);
  s.lineTo(wTop / 2, 0);
  s.lineTo(wBot / 2, -len * 0.88);
  const teeth = 5;
  for (let i = 0; i <= teeth; i++) {
    const x = wBot / 2 - (i / teeth) * wBot;
    const y = -len * (i % 2 === 0 ? 1 : 0.9);
    s.lineTo(x, y);
  }
  s.lineTo(-wTop / 2, 0);
  const m = mesh(new THREE.ShapeGeometry(s), material);
  m.castShadow = true;
  return m;
}

/** Total standing height ≈ 5.4 world units (village doors are 5.4 tall). */
export function buildArin(): ArinRig {
  const root = new THREE.Group();
  root.name = 'arin-vale';

  const hips = new THREE.Group();
  hips.position.y = 2.62;
  root.add(hips);
  hips.add(box(1.06, 0.62, 0.66, PANTS, 0, 0.02, 0));                 // pelvis
  hips.add(box(1.14, 0.3, 0.74, LEATHER, 0, 0.34, 0));                // belt
  hips.add(box(0.34, 0.26, 0.1, GOLD, 0, 0.34, 0.4));                 // buckle
  hips.add(box(0.44, 0.56, 0.3, LEATHER, -0.72, 0.02, 0.05));         // satchel (left hip)
  hips.add(box(0.46, 0.18, 0.32, CAPE_DARK, -0.72, 0.32, 0.05));      // satchel flap
  hips.add(ball(0.13, GOLD, -0.72, 0.2, 0.22));                       // satchel clasp

  // ---- legs (hip joint -> thigh -> knee -> shin -> ankle -> boot) ----
  const makeLeg = (side: 1 | -1) => {
    const thigh = new THREE.Group();
    thigh.position.set(0.34 * side, -0.18, 0);
    thigh.add(limb(0.35, 0.27, 1.18, PANTS));
    thigh.add(ball(0.31, PANTS, 0, -0.1, 0, 1, 1.25, 1));
    const shin = new THREE.Group();
    shin.position.y = -1.18;
    shin.add(limb(0.26, 0.2, 1.08, PANTS));
    shin.add(mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.5, 10), BOOT, 0, -0.82, 0)); // boot cuff
    shin.add(box(0.52, 0.12, 0.52, LEATHER, 0, -0.62, 0));            // boot strap
    const foot = new THREE.Group();
    foot.position.y = -1.12;
    foot.add(box(0.42, 0.3, 0.86, BOOT, 0, -0.12, 0.16));             // boot
    foot.add(box(0.46, 0.14, 0.94, DARK, 0, -0.3, 0.18));             // sole
    foot.add(ball(0.2, BOOT, 0, -0.16, 0.56, 1.05, 0.75, 1));         // toe
    shin.add(foot);
    thigh.add(shin);
    hips.add(thigh);
    return { thigh, shin, foot };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---- torso: earthy tunic under the maroon cape ----
  const torso = new THREE.Group();
  torso.position.y = 0.42;
  hips.add(torso);
  const tunicBody = mesh(new THREE.CylinderGeometry(0.62, 0.74, 1.36, 14), TUNIC, 0, 0.66, 0);
  tunicBody.scale.set(1.08, 1, 0.62);
  torso.add(tunicBody);
  const skirt = mesh(new THREE.CylinderGeometry(0.72, 0.98, 0.56, 14, 1, true), TUNIC_DARK, 0, 0.0, 0);
  skirt.scale.set(1.05, 1, 0.66);
  torso.add(skirt);                                                    // tunic flare
  torso.add(box(0.58, 1.05, 0.1, SHIRT, 0, 0.62, 0.39));              // shirt front
  torso.add(box(1.34, 0.34, 0.8, CAPE_DARK, 0, 1.28, 0));             // cape shoulder base
  const strap = box(0.2, 1.6, 0.08, LEATHER, 0, 0.7, 0.43);           // diagonal strap
  strap.rotation.z = 0.62;
  torso.add(strap);
  const brooch = star(0.2, GOLD);                                      // gold star brooch
  brooch.position.set(0, 1.18, 0.5);
  torso.add(brooch);

  // ---- maroon star cape ----
  const cape = new THREE.Group();
  cape.position.set(0, 1.52, -0.3);
  const mantle = mesh(new THREE.CylinderGeometry(0.52, 0.92, 0.62, 14, 1, true), CAPE, 0, -0.12, 0.08);
  mantle.scale.set(1.15, 1, 0.78);
  cape.add(mantle);                                                    // shoulder mantle
  const collar = mesh(new THREE.TorusGeometry(0.44, 0.17, 10, 18), CAPE_DARK, 0, 0.16, 0.16);
  collar.rotation.x = Math.PI / 2 - 0.22;
  cape.add(collar);
  const backPanel = capePanel(1.15, 1.85, 2.95, CAPE);
  backPanel.position.set(0, -0.25, -0.22);
  cape.add(backPanel);
  for (const side of [-1, 1] as const) {
    const sidePanel = capePanel(0.7, 1.15, 2.55, CAPE_DARK);
    sidePanel.position.set(0.52 * side, -0.28, -0.12);
    sidePanel.rotation.y = -0.55 * side;
    cape.add(sidePanel);
    const frontFlap = capePanel(0.5, 0.72, 1.5, CAPE);
    frontFlap.position.set(0.62 * side, -0.3, 0.42);
    frontFlap.rotation.y = 0.35 * side;
    frontFlap.rotation.x = 0.08;
    cape.add(frontFlap);
  }
  // gold stars scattered on the back panel (visible from behind)
  const starSpots: Array<[number, number, number]> = [
    [-0.45, -1.1, 0.17], [0.38, -1.45, 0.2], [-0.15, -1.95, 0.15],
    [0.55, -2.3, 0.16], [-0.6, -2.45, 0.19], [0.05, -2.7, 0.14],
  ];
  for (const [x, y, r] of starSpots) {
    const st = star(r, GOLD);
    st.position.set(x, y - 0.25, -0.26);
    st.rotation.y = Math.PI;
    cape.add(st);
  }
  torso.add(cape);

  // ---- arms (shoulder -> upper arm -> elbow -> forearm -> hand) ----
  const makeArm = (side: 1 | -1) => {
    const upper = new THREE.Group();
    upper.position.set(0.78 * side, 1.24, 0);
    upper.add(ball(0.37, CAPE, 0, 0.04, 0, 1, 0.95, 1));              // cape shoulder pad
    upper.add(limb(0.27, 0.22, 0.95, SLEEVE));
    const fore = new THREE.Group();
    fore.position.y = -0.95;
    fore.add(limb(0.21, 0.18, 0.85, SLEEVE));
    fore.add(mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.36, 10), CAPE_DARK, 0, -0.68, 0)); // cuff
    fore.add(box(0.42, 0.1, 0.42, GOLD, 0, -0.5, 0));                 // cuff band
    const hand = ball(0.26, SKIN, 0, -1.04, 0.02, 0.85, 1.15, 0.9);
    fore.add(hand);
    fore.add(ball(0.11, SKIN, -0.19 * side, -0.97, 0.14));            // thumb
    for (let f = -1; f <= 1; f++) {                                    // fingers
      const finger = mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.3, 6),
        SKIN, f * 0.13, -1.34, 0.05);
      finger.rotation.x = 0.18;
      fore.add(finger);
    }
    upper.add(fore);
    torso.add(upper);
    return { upper, fore };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ---- staff in the right hand, Prism in its curled top ----
  // Arin's Prism is his personal Resonite shard, separate from the
  // five Key Shards; it now crowns the staff instead of the chest.
  const staff = new THREE.Group();
  staff.name = 'arin-staff';
  staff.position.set(0, -1.04, 0.1);
  const shaft = mesh(new THREE.CylinderGeometry(0.065, 0.09, 4.9, 9), STAFF_WOOD, 0, 0.55, 0);
  staff.add(shaft);
  staff.add(ball(0.13, STAFF_WOOD, 0, -1.92, 0));                      // butt cap
  for (const y of [-1.25, 0.95, 2.5]) {
    staff.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 9), GOLD, 0, y, 0)); // gold bands
  }
  const curl = mesh(new THREE.TorusGeometry(0.44, 0.095, 9, 22, Math.PI * 1.55), STAFF_WOOD, 0, 3.3, 0);
  curl.rotation.z = Math.PI * 0.72;
  staff.add(curl);
  const prismMat = std(0xd9c8ff, {
    emissive: 0x7a3fe0, emissiveIntensity: 1.7, roughness: 0.15, flatShading: true,
  });
  const prismBaseY = 3.3;
  const prism = mesh(new THREE.OctahedronGeometry(0.36, 0), prismMat, 0, prismBaseY, 0);
  prism.scale.y = 1.75;
  prism.name = 'arins-prism';
  staff.add(prism);
  const halo = mesh(new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshBasicMaterial({ color: 0xb98cff, transparent: true, opacity: 0.18, depthWrite: false }),
    0, prismBaseY, 0);
  halo.scale.y = 1.75;
  halo.castShadow = false;
  staff.add(halo);
  armR.fore.add(staff);

  // ---- head: silver messy hair, violet eyes ----
  const head = new THREE.Group();
  head.position.y = 1.78;
  torso.add(head);
  head.add(mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 10), SKIN, 0, -0.18, 0)); // neck
  head.add(ball(0.62, SKIN, 0, 0.42, 0, 0.94, 1.08, 0.98));           // skull/face
  head.add(ball(0.34, SKIN, 0, 0.06, 0.34, 0.9, 0.8, 0.9));           // jaw/chin softness
  head.add(ball(0.13, SKIN, -0.58, 0.42, 0, 0.55, 1, 0.8));           // ears
  head.add(ball(0.13, SKIN, 0.58, 0.42, 0, 0.55, 1, 0.8));
  for (const side of [-1, 1] as const) {
    head.add(ball(0.13, EYE, 0.24 * side, 0.48, 0.55, 0.85, 1.45, 0.45));
    head.add(ball(0.045, std(0xffffff, { roughness: 0.2 }), 0.2 * side, 0.58, 0.63));
    const brow = box(0.3, 0.06, 0.06, HAIR_SHADE, 0.25 * side, 0.74, 0.56);
    brow.rotation.z = -0.16 * side;
    head.add(brow);
    const lash = box(0.26, 0.05, 0.05, DARK, 0.24 * side, 0.66, 0.58);
    lash.rotation.z = 0.22 * side;
    head.add(lash);
    head.add(ball(0.13, BLUSH, 0.42 * side, 0.24, 0.48, 1, 0.55, 0.4)); // blush
  }
  const nose = mesh(new THREE.ConeGeometry(0.09, 0.24, 8), SKIN, 0, 0.32, 0.62);
  nose.rotation.x = Math.PI / 2 + 0.35;
  head.add(nose);
  head.add(box(0.24, 0.05, 0.05, std(0xa85a4a), 0, 0.1, 0.58));       // mouth
  // messy silver hair: cap + swept spikes + fringe + long side locks
  head.add(ball(0.7, HAIR, 0, 0.64, -0.12, 1.04, 0.95, 1.04));
  head.add(ball(0.62, HAIR_SHADE, 0, 0.4, -0.3, 1.0, 1.05, 0.9));     // back hair mass
  const spikes: Array<[number, number, number, number, number]> = [
    [0, 1.34, 0.05, 0.1, 0.95], [-0.44, 1.2, 0.12, 0.6, 0.88], [0.44, 1.2, 0.12, -0.6, 0.88],
    [-0.66, 0.95, -0.05, 1.0, 0.8], [0.66, 0.95, -0.05, -1.0, 0.8],
    [-0.32, 1.08, 0.48, 0.38, 0.72], [0.32, 1.08, 0.48, -0.38, 0.72], [0, 1.0, 0.56, 0.05, 0.64],
    [-0.48, 1.02, -0.46, 0.55, 0.85], [0.48, 1.02, -0.46, -0.55, 0.85], [0, 1.26, -0.42, 0, 0.9],
    [-0.7, 0.62, -0.3, 1.15, 0.7], [0.7, 0.62, -0.3, -1.15, 0.7],
  ];
  spikes.forEach(([x, y, z, tilt, len], i) => {
    const spike = mesh(new THREE.ConeGeometry(0.25, len, 7),
      i % 3 === 0 ? HAIR_LIGHT : i % 3 === 1 ? HAIR : HAIR_SHADE, x, y, z);
    spike.rotation.z = tilt;
    spike.rotation.x = z > 0.3 ? 0.5 : z < -0.3 ? -0.45 : 0;
    head.add(spike);
  });
  for (let i = -2; i <= 2; i++) {                                      // fringe
    const fringe = mesh(new THREE.ConeGeometry(0.18, 0.68 - Math.abs(i) * 0.07, 7),
      i % 2 ? HAIR : HAIR_LIGHT, i * 0.24, 0.92, 0.54);
    fringe.rotation.x = Math.PI - 0.35;
    fringe.rotation.z = i * 0.14;
    head.add(fringe);
  }
  for (const side of [-1, 1] as const) {                               // side locks
    const lock = mesh(new THREE.ConeGeometry(0.21, 1.1, 7), HAIR, 0.62 * side, 0.22, 0.16);
    lock.rotation.x = Math.PI;
    lock.rotation.z = 0.12 * side;
    head.add(lock);
  }
  const ahoge = mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 14, Math.PI * 1.15), HAIR_LIGHT, 0.08, 1.52, 0.05);
  ahoge.rotation.z = 0.5;
  head.add(ahoge);
  head.add(ball(0.11, GOLD, -0.54, 0.88, 0.34));                      // gold hair clasp

  return {
    root, hips, torso, head,
    upperArmL: armL.upper, forearmL: armL.fore,
    upperArmR: armR.upper, forearmR: armR.fore,
    thighL: legL.thigh, shinL: legL.shin, footL: legL.foot,
    thighR: legR.thigh, shinR: legR.shin, footR: legR.foot,
    cape, scarfTail: cape, staff, prism, prismHalo: halo, prismBaseY,
  };
}
