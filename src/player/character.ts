import * as THREE from 'three';

/**
 * Arin Vale — Phase 3.1 articulated 3D character.
 *
 * No external character asset exists in the repository yet, so this is a
 * clearly-reported temporary articulated placeholder: a fully 3D,
 * jointed, stylized anime-inspired model built from primitives with
 * original sci-fi-fantasy clothing. It is NOT a finished sculpted model
 * and NOT a flat sprite / capsule. The rig (named joint groups) is the
 * stable interface the animation system drives, so a future GLTF model
 * can replace the meshes without changing movement code.
 *
 * Phase 3.1.1: proportions/clothing/hair/scarf/backpack/boots/hands and
 * Prism presentation improved; still an articulated placeholder, NOT a
 * finished sculpted model. Asset pipeline: docs/character-asset-pipeline.md
 * (GLB must expose the same joint names at the same scale/origin).
 */
export const CHARACTER_ASSET_SPEC = {
  heightUnits: 5.4,
  origin: 'ground level between feet, faces +Z at rotation 0',
  joints: ['hips', 'torso', 'head', 'upperArmL', 'forearmL', 'upperArmR',
    'forearmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
    'scarfTail', 'prism'],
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
  scarfTail: THREE.Group;
  prism: THREE.Mesh;
  prismHalo: THREE.Mesh;
}

const std = (color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.03, ...opts });

const SKIN = std(0xf2c49b, { roughness: 0.65 });
const HAIR = std(0x2b2f5e, { roughness: 0.55, flatShading: true });       // deep indigo
const JACKET = std(0x146b73, { roughness: 0.7 });                          // teal sky-ferry jacket
const JACKET_DARK = std(0x0d4750, { roughness: 0.72 });
const SHIRT = std(0xf3e3c2);
const SCARF = std(0xd6493b, { roughness: 0.9 });                           // coral-red scarf
const PANTS = std(0x35406b, { roughness: 0.85 });
const BOOT = std(0x5d3c20, { roughness: 0.75 });
const LEATHER = std(0x8a5a33);
const GOLD = std(0xd9a441, { metalness: 0.55, roughness: 0.35 });
const DARK = std(0x1c1e2e, { roughness: 0.5 });
const EYE = std(0x27356e, { roughness: 0.25, emissive: 0x101c4a, emissiveIntensity: 0.6 });
const HAIR_LIGHT = std(0x4a55a8, { roughness: 0.5, flatShading: true });
const BLUSH = std(0xf0a08a, { roughness: 0.9 });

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
const limb = (rTop: number, rBottom: number, len: number, m: THREE.Material) => {
  // Cylinder hanging down from its joint origin.
  const c = mesh(new THREE.CylinderGeometry(rTop, rBottom, len, 10), m, 0, -len / 2, 0);
  return c;
};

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
  hips.add(box(0.44, 0.56, 0.3, LEATHER, 0.72, 0.05, 0.08));          // side pouch
  hips.add(ball(0.16, GOLD, 0.72, 0.36, 0.24));                       // pouch clasp

  // ---- legs (hip joint -> thigh -> knee -> shin -> ankle -> boot) ----
  const makeLeg = (side: 1 | -1) => {
    const thigh = new THREE.Group();
    thigh.position.set(0.34 * side, -0.18, 0);
    thigh.add(limb(0.35, 0.27, 1.18, PANTS));
    thigh.add(ball(0.31, PANTS, 0, -0.1, 0, 1, 1.25, 1));
    thigh.add(ball(0.24, LEATHER, 0, -1.14, 0.2, 1.05, 0.9, 0.65));   // knee pad
    const shin = new THREE.Group();
    shin.position.y = -1.18;
    shin.add(limb(0.26, 0.2, 1.08, PANTS));
    shin.add(box(0.4, 0.78, 0.14, LEATHER, 0, -0.55, 0.24));          // shin guard
    shin.add(mesh(new THREE.CylinderGeometry(0.29, 0.33, 0.42, 10), BOOT, 0, -0.9, 0)); // boot cuff
    shin.add(box(0.5, 0.12, 0.5, GOLD, 0, -0.7, 0));                  // boot strap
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

  // ---- torso ----
  const torso = new THREE.Group();
  torso.position.y = 0.42;
  hips.add(torso);
  const jacketBody = mesh(new THREE.CylinderGeometry(0.62, 0.74, 1.36, 14), JACKET, 0, 0.66, 0);
  jacketBody.scale.set(1.08, 1, 0.62);                                 // tapered torso
  torso.add(jacketBody);
  const skirt = mesh(new THREE.CylinderGeometry(0.72, 0.94, 0.52, 14, 1, true), JACKET_DARK, 0, 0.02, 0);
  skirt.scale.set(1.05, 1, 0.66);
  torso.add(skirt);                                                    // jacket flare
  torso.add(box(0.62, 1.1, 0.1, SHIRT, 0, 0.62, 0.39));               // shirt front
  torso.add(box(0.3, 0.34, 0.12, JACKET_DARK, -0.48, 0.28, 0.4));      // pockets
  torso.add(box(0.3, 0.34, 0.12, JACKET_DARK, 0.48, 0.28, 0.4));
  torso.add(box(1.34, 0.34, 0.8, JACKET_DARK, 0, 1.28, 0));           // shoulders/collar base
  torso.add(box(0.16, 1.2, 0.08, GOLD, -0.38, 0.66, 0.4));            // jacket trim
  torso.add(box(0.16, 1.2, 0.08, GOLD, 0.38, 0.66, 0.4));
  const strap = box(0.22, 1.7, 0.08, LEATHER, 0, 0.72, 0.43);         // diagonal gear strap
  strap.rotation.z = 0.62;
  torso.add(strap);
  torso.add(box(0.95, 1.15, 0.42, LEATHER, 0, 0.72, -0.58));          // backpack
  torso.add(box(0.99, 0.3, 0.46, JACKET_DARK, 0, 1.32, -0.58));       // pack flap
  torso.add(box(0.62, 0.55, 0.16, JACKET_DARK, 0, 0.52, -0.84));       // pack pocket
  torso.add(box(0.14, 1.15, 0.08, DARK, -0.3, 0.72, -0.82));           // pack straps
  torso.add(box(0.14, 1.15, 0.08, DARK, 0.3, 0.72, -0.82));
  torso.add(ball(0.13, GOLD, 0, 1.05, -0.86));                         // pack clasp
  const roll = mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.0, 10), SCARF, 0, 1.52, -0.58);
  roll.rotation.z = Math.PI / 2;
  torso.add(roll);                                                    // bedroll

  // scarf ring + animated tail
  const scarfRing = mesh(new THREE.TorusGeometry(0.42, 0.19, 10, 18), SCARF, 0, 1.52, 0.02);
  scarfRing.rotation.x = Math.PI / 2 - 0.18;
  torso.add(scarfRing);
  const scarfTail = new THREE.Group();
  scarfTail.position.set(0.3, 1.48, -0.3);
  const tailMesh = box(0.42, 1.25, 0.1, SCARF, 0, -0.62, 0);
  scarfTail.add(tailMesh);
  const tail2 = box(0.34, 0.9, 0.09, SCARF, -0.34, -0.45, -0.06);
  tail2.rotation.z = 0.18;
  scarfTail.add(tail2);
  scarfTail.add(box(0.44, 0.16, 0.12, GOLD, 0, -1.28, 0));
  scarfTail.add(ball(0.2, SCARF, -0.28, 0.08, 0.34, 1, 0.85, 1));      // scarf knot
  torso.add(scarfTail);

  // Arin's Prism — personal Resonite shard worn at the chest, separate
  // from the five Key Shards. Emissive + halo, no extra point light.
  const prismMat = std(0xcfe9ff, {
    emissive: 0x7a4fe0, emissiveIntensity: 1.6, roughness: 0.15, flatShading: true,
  });
  const prism = mesh(new THREE.OctahedronGeometry(0.38, 0), prismMat, -0.52, 1.18, 0.54);
  prism.scale.y = 1.9;
  prism.name = 'arins-prism';
  torso.add(prism);
  const capTop = mesh(new THREE.ConeGeometry(0.17, 0.3, 8), GOLD, -0.52, 1.98, 0.54);
  torso.add(capTop);
  const capBot = mesh(new THREE.ConeGeometry(0.15, 0.26, 8), GOLD, -0.52, 0.42, 0.54);
  capBot.rotation.x = Math.PI;
  torso.add(capBot);
  const halo = mesh(new THREE.OctahedronGeometry(0.56, 0),
    new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.16, depthWrite: false }),
    prism.position.x, prism.position.y, prism.position.z);
  halo.scale.y = 1.9;
  halo.castShadow = false;
  torso.add(halo);
  torso.add(mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 16), GOLD, -0.52, 1.62, 0.5)); // pendant ring

  // ---- arms (shoulder -> upper arm -> elbow -> forearm -> hand) ----
  const makeArm = (side: 1 | -1) => {
    const upper = new THREE.Group();
    upper.position.set(0.78 * side, 1.24, 0);
    upper.add(ball(0.36, JACKET, 0, 0.02, 0, 1, 0.95, 1));            // shoulder pad
    upper.add(limb(0.27, 0.22, 0.95, JACKET));
    const fore = new THREE.Group();
    fore.position.y = -0.95;
    fore.add(limb(0.21, 0.18, 0.85, JACKET_DARK));
    fore.add(ball(0.2, JACKET_DARK, 0, -0.06, -0.14, 1, 0.9, 0.8));    // elbow pad
    fore.add(mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.34, 10), LEATHER, 0, -0.7, 0)); // bracer
    fore.add(box(0.4, 0.1, 0.4, GOLD, 0, -0.52, 0));                  // bracer band
    const hand = ball(0.26, SKIN, 0, -1.04, 0.02, 0.85, 1.15, 0.9);  // hand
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

  // ---- head: anime-inspired, original design ----
  const head = new THREE.Group();
  head.position.y = 1.78;
  torso.add(head);
  head.add(mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.42, 10), SKIN, 0, -0.18, 0)); // neck
  head.add(ball(0.62, SKIN, 0, 0.42, 0, 0.94, 1.08, 0.98));           // skull/face
  head.add(ball(0.34, SKIN, 0, 0.06, 0.34, 0.9, 0.8, 0.9));           // jaw/chin softness
  head.add(ball(0.13, SKIN, -0.58, 0.42, 0, 0.55, 1, 0.8));           // ears
  head.add(ball(0.13, SKIN, 0.58, 0.42, 0, 0.55, 1, 0.8));
  // eyes (large anime style), brows, nose, mouth
  for (const side of [-1, 1] as const) {
    head.add(ball(0.13, EYE, 0.24 * side, 0.48, 0.55, 0.85, 1.45, 0.45));
    head.add(ball(0.045, std(0xffffff, { roughness: 0.2 }), 0.2 * side, 0.58, 0.63));
    const brow = box(0.3, 0.06, 0.06, HAIR, 0.25 * side, 0.74, 0.56);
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
  // spiky indigo hair: cap + swept spikes + side locks + ahoge
  head.add(ball(0.68, HAIR, 0, 0.62, -0.1, 1.02, 0.92, 1.02));
  const spikes: Array<[number, number, number, number, number]> = [
    // x, y, z, tiltZ, length
    [0, 1.32, 0.05, 0.1, 0.95], [-0.42, 1.18, 0.12, 0.55, 0.85], [0.42, 1.18, 0.12, -0.55, 0.85],
    [-0.62, 0.95, -0.05, 0.95, 0.75], [0.62, 0.95, -0.05, -0.95, 0.75],
    [-0.3, 1.05, 0.48, 0.35, 0.7], [0.3, 1.05, 0.48, -0.35, 0.7], [0, 0.98, 0.55, 0.05, 0.62],
    [-0.45, 1.0, -0.45, 0.5, 0.8], [0.45, 1.0, -0.45, -0.5, 0.8], [0, 1.22, -0.4, 0, 0.85],
  ];
  spikes.forEach(([x, y, z, tilt, len], i) => {
    const spike = mesh(new THREE.ConeGeometry(0.24, len, 7), i % 3 === 0 ? HAIR_LIGHT : HAIR, x, y, z);
    spike.rotation.z = tilt;
    spike.rotation.x = z > 0.3 ? 0.5 : z < -0.3 ? -0.45 : 0;
    head.add(spike);
  });
  for (let i = -2; i <= 2; i++) {                                      // fringe
    const fringe = mesh(new THREE.ConeGeometry(0.17, 0.62 - Math.abs(i) * 0.07, 7),
      i % 2 ? HAIR : HAIR_LIGHT, i * 0.24, 0.92, 0.52);
    fringe.rotation.x = Math.PI - 0.35;
    fringe.rotation.z = i * 0.14;
    head.add(fringe);
  }
  for (const side of [-1, 1] as const) {                               // side locks
    const lock = mesh(new THREE.ConeGeometry(0.2, 0.95, 7), HAIR, 0.6 * side, 0.28, 0.18);
    lock.rotation.x = Math.PI;                                        // point down
    lock.rotation.z = 0.12 * side;
    head.add(lock);
  }
  const ahoge = mesh(new THREE.TorusGeometry(0.26, 0.07, 8, 14, Math.PI * 1.15), HAIR, 0.08, 1.5, 0.05);
  ahoge.rotation.z = 0.5;
  head.add(ahoge);
  // gold hair clasp (Listener marker)
  head.add(ball(0.11, GOLD, -0.52, 0.86, 0.34));

  return {
    root, hips, torso, head,
    upperArmL: armL.upper, forearmL: armL.fore,
    upperArmR: armR.upper, forearmR: armR.fore,
    thighL: legL.thigh, shinL: legL.shin, footL: legL.foot,
    thighR: legR.thigh, shinR: legR.shin, footR: legR.foot,
    scarfTail, prism, prismHalo: halo,
  };
}
