import * as THREE from 'three';
import type { PlayerAnimState } from './animation';

/**
 * Arin Vale — pixel-sprite presentation in the 3D Auralis world
 * (Darkrise-style: a detailed 2D pixel character billboarded inside a
 * real 3D environment, like the user-approved mage reference reel).
 *
 * Original procedural pixel art drawn at runtime on a small canvas
 * (72x88) and shown with NearestFilter, so pixels stay crisp — no
 * external asset, no download, no copied artwork. Three facings
 * (front / back / side, side mirrored) are chosen from the angle
 * between Arin's facing and the camera, so walking toward the camera
 * shows his face, walking away shows the star cape, and strafing
 * shows the profile — exactly the reel's WalkForward / WalkBack /
 * Run / Cast / Death / Idle set, plus jump / fall / land.
 *
 * The billboard rotates around Y only (cylindrical), so feet stay
 * planted on the terrain and the sprite never tilts like a card.
 * Gameplay (movement, collision, camera, controls) is untouched;
 * this module only replaces how Arin is drawn and animated.
 */

export type SpriteDirection = 'front' | 'back' | 'side';

/** Pure helper (unit-testable): facing vs camera -> sprite direction.
 *  dot = cos(angle between facing vector and vector-to-camera). */
export function directionForDot(dot: number): SpriteDirection {
  if (dot > 0.45) return 'front';   // facing the camera
  if (dot < -0.45) return 'back';   // facing away (cape view)
  return 'side';                    // profile
}

export const SPRITE_FRAME_COUNTS: Record<PlayerAnimState, number> = {
  idle: 4, walk: 8, run: 8, jump: 2, fall: 2, land: 2, cast: 6, death: 4,
};

const W = 72;
const H = 88;
const CAST_DURATION = 1.15;

// palette — silver hair, maroon star cape, violet Prism (reference mood)
const C = {
  outline: '#241423',
  hair: '#cfc9e6', hairLight: '#f4f0ff', hairShade: '#8f86bd', hairDeep: '#665e94',
  skin: '#f2c49b', skinShade: '#d99a6c', blush: '#e88a72',
  eye: '#7a3fe0', eyeDark: '#2a1450',
  cape: '#6e2436', capeLight: '#8c3049', capeDark: '#451626', capeDeep: '#2e0f1c',
  gold: '#e8b84b', goldDark: '#b57f26',
  tunic: '#6b5138', tunicDark: '#46332a', shirt: '#e8dcc0',
  pants: '#4a3b33', boot: '#5d3c20', bootDark: '#3a2513', leather: '#7a4e2c',
  staff: '#6b4423', staffDark: '#4a2c14',
  prism: '#c9a8ff', prismCore: '#f0e6ff', prismDeep: '#7a3fe0',
};

interface Pose {
  bob: number;        // vertical body offset (px, +down)
  crouch: number;     // extra squash (px)
  legSwing: number;   // -1..1 stride
  legLift: number;    // foot lift amount
  armSwing: number;   // left arm swing -1..1
  capeFlow: number;   // 0..1 cape trailing/flare
  capeSway: number;   // -1..1 sideways sway
  staffRaise: number; // 0 held upright .. 1 raised overhead (cast)
  staffThrust: number;// 0..1 thrust forward
  glow: number;       // prism glow radius multiplier
  lean: number;       // body lean px (side view, +forward)
  eyesClosed: boolean;
  armsUp: boolean;    // jump/fall
  sprawl: boolean;    // death
}

const BASE_POSE: Pose = {
  bob: 0, crouch: 0, legSwing: 0, legLift: 0, armSwing: 0,
  capeFlow: 0.15, capeSway: 0, staffRaise: 0, staffThrust: 0,
  glow: 1, lean: 0, eyesClosed: false, armsUp: false, sprawl: false,
};

/** Pose for a state+frame. Pure function — also used by logic tests. */
export function poseFor(state: PlayerAnimState, frame: number): Pose {
  const p: Pose = { ...BASE_POSE };
  const n = SPRITE_FRAME_COUNTS[state];
  const f = ((frame % n) + n) % n;
  const ph = (f / n) * Math.PI * 2;
  switch (state) {
    case 'idle':
      p.bob = Math.sin(ph) * 1;
      p.capeSway = Math.sin(ph) * 0.5;
      p.glow = 1 + Math.sin(ph) * 0.18;
      break;
    case 'walk':
      p.legSwing = Math.sin(ph);
      p.legLift = Math.max(0, Math.cos(ph));
      p.armSwing = Math.sin(ph);
      p.bob = -Math.abs(Math.cos(ph)) * 1.6;
      p.capeFlow = 0.45; p.capeSway = Math.sin(ph) * 0.7;
      break;
    case 'run':
      p.legSwing = Math.sin(ph) * 1.35;
      p.legLift = Math.max(0, Math.cos(ph)) * 1.5;
      p.armSwing = Math.sin(ph) * 1.3;
      p.bob = -Math.abs(Math.cos(ph)) * 2.6;
      p.capeFlow = 1; p.capeSway = Math.sin(ph) * 0.9; p.lean = 3;
      break;
    case 'jump':
      p.legSwing = 0.7; p.legLift = 1.4; p.armsUp = true;
      p.capeFlow = 0.85; p.bob = -1;
      break;
    case 'fall':
      p.legSwing = -0.55; p.legLift = 0.7; p.armsUp = true;
      p.capeFlow = 1; p.capeSway = f === 0 ? -0.6 : 0.6;
      break;
    case 'land':
      p.crouch = f === 0 ? 4 : 2;
      p.legSwing = 0.35; p.capeFlow = 0.55;
      break;
    case 'cast': {
      // raise (0-2) -> thrust (3-4) -> recover (5)
      const raise = [0.35, 0.8, 1, 0.55, 0.3, 0.1][f];
      const thrust = [0, 0, 0.15, 1, 0.85, 0.25][f];
      p.staffRaise = raise; p.staffThrust = thrust;
      p.glow = 1 + thrust * 1.6 + raise * 0.5;
      p.capeFlow = 0.35 + thrust * 0.65;
      p.bob = -raise * 1.2 + thrust * 0.6;
      p.legSwing = 0.3;
      break;
    }
    case 'death':
      p.sprawl = true; p.eyesClosed = true; p.glow = 0.35;
      p.capeFlow = 0.9; p.armSwing = 0;
      break;
  }
  return p;
}

// ---------------------------------------------------------------------
// Pixel painter: tiny helpers over a 72x88 canvas. Shapes are drawn
// blocky on purpose; NearestFilter keeps every pixel hard-edged.
// ---------------------------------------------------------------------
type Ctx = CanvasRenderingContext2D;

function poly(ctx: Ctx, pts: Array<[number, number]>, fill: string, outline = true): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) { ctx.strokeStyle = C.outline; ctx.lineWidth = 1; ctx.stroke(); }
}
function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function limb(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, fill: string): void {
  ctx.strokeStyle = C.outline; ctx.lineWidth = w + 2; ctx.lineCap = 'square';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function star(ctx: Ctx, x: number, y: number, r: number): void {
  rect(ctx, x - r, y - 1, r * 2 + 1, 2, C.gold);
  rect(ctx, x - 1, y - r, 2, r * 2 + 1, C.gold);
  rect(ctx, x - 1, y - 1, 2, 2, '#ffe9a8');
}
function prism(ctx: Ctx, x: number, y: number, glow: number): void {
  const gr = 7 * glow;
  const g = ctx.createRadialGradient(x, y, 1, x, y, gr);
  g.addColorStop(0, 'rgba(201,168,255,0.85)');
  g.addColorStop(0.45, 'rgba(122,63,224,0.38)');
  g.addColorStop(1, 'rgba(122,63,224,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - gr, y - gr, gr * 2, gr * 2);
  poly(ctx, [[x, y - 6], [x + 4, y], [x, y + 7], [x - 4, y]], C.prism);
  poly(ctx, [[x, y - 6], [x + 4, y], [x, y + 1]], C.prismCore, false);
  poly(ctx, [[x - 4, y], [x, y + 1], [x, y + 7]], C.prismDeep, false);
  rect(ctx, x - 1, y - 3, 2, 3, '#ffffff');
}
/** Staff from hand (hx,hy) with raise/thrust; returns prism position. */
function staff(ctx: Ctx, hx: number, hy: number, p: Pose, dir: SpriteDirection): [number, number] {
  const raise = p.staffRaise, thrust = p.staffThrust;
  // top of staff: upright beside head -> overhead -> thrust forward
  const sideSign = dir === 'side' ? 1 : 1;
  let tx = hx + 2 * sideSign;
  let ty = hy - 34;
  tx = tx + (hx - 4 - tx) * raise + thrust * 13 * sideSign;
  ty = ty + (hy - 44 - ty) * raise + thrust * 12;
  const bx = hx - (tx - hx) * 0.62;         // butt end below the hand
  const by = hy - (ty - hy) * 0.62;
  limb(ctx, bx, by, tx, ty, 3, C.staff);
  rect(ctx, hx - 2, hy - 12, 4, 2, C.goldDark);   // gold band
  // curled top around the prism
  ctx.strokeStyle = C.staffDark; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(tx, ty - 3, 6, Math.PI * 0.9, Math.PI * 2.35); ctx.stroke();
  ctx.strokeStyle = C.staff; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(tx, ty - 3, 6, Math.PI * 0.9, Math.PI * 2.35); ctx.stroke();
  prism(ctx, tx, ty - 3, p.glow);
  return [tx, ty - 3];
}

function hairFront(ctx: Ctx, cx: number, top: number): void {
  // messy silver spikes + fringe (front)
  poly(ctx, [
    [cx - 11, top + 12], [cx - 13, top + 2], [cx - 8, top + 5], [cx - 9, top - 4],
    [cx - 3, top + 2], [cx - 1, top - 6], [cx + 3, top + 1], [cx + 8, top - 5],
    [cx + 9, top + 4], [cx + 13, top + 1], [cx + 11, top + 12], [cx + 8, top + 8],
    [cx + 5, top + 13], [cx + 2, top + 8], [cx - 2, top + 14], [cx - 5, top + 8],
    [cx - 8, top + 13],
  ], C.hair);
  poly(ctx, [[cx - 9, top + 3], [cx - 3, top], [cx - 2, top + 7], [cx - 7, top + 8]], C.hairLight, false);
  poly(ctx, [[cx + 4, top + 1], [cx + 9, top + 4], [cx + 8, top + 9], [cx + 4, top + 7]], C.hairShade, false);
  // side locks
  poly(ctx, [[cx - 12, top + 9], [cx - 8, top + 10], [cx - 9, top + 24], [cx - 12, top + 20]], C.hairShade);
  poly(ctx, [[cx + 12, top + 9], [cx + 8, top + 10], [cx + 9, top + 24], [cx + 12, top + 20]], C.hairShade);
  rect(ctx, cx - 11, top + 8, 3, 3, C.gold); // hair clasp
}

function drawFrontBack(ctx: Ctx, dir: 'front' | 'back', p: Pose): void {
  const cx = 36;
  const ground = 85;
  const bob = p.bob + p.crouch;
  const hipY = 58 + bob;
  const shoulderY = 38 + bob;
  const headTop = 8 + bob;
  const sway = p.capeSway * 2;
  const flare = 4 + p.capeFlow * 7;

  // cape behind everything (front) / main body cover (back)
  const capeTopY = shoulderY - 4;
  const capeBotY = ground - 6 - p.capeFlow * 3;
  poly(ctx, [
    [cx - 10, capeTopY], [cx + 10, capeTopY],
    [cx + 12 + flare + sway, capeBotY - 8],
    [cx + 9 + flare * 0.7 + sway, capeBotY], [cx + 5 + sway, capeBotY - 6],
    [cx + 1 + sway, capeBotY + 1], [cx - 3 + sway, capeBotY - 6],
    [cx - 8 - flare * 0.7 + sway, capeBotY], [cx - 12 - flare + sway, capeBotY - 8],
  ], dir === 'back' ? C.cape : C.capeDark);
  // cape shading fold + stars (stars mainly read from the back)
  poly(ctx, [[cx + 2, capeTopY + 4], [cx + 10, capeTopY + 2],
    [cx + 11 + flare + sway, capeBotY - 9], [cx + 4 + sway, capeBotY - 4]], C.capeDeep, false);
  if (dir === 'back') {
    star(ctx, cx - 7 + sway, 52 + bob, 3);
    star(ctx, cx + 6 + sway, 60 + bob, 3);
    star(ctx, cx - 3 + sway, 70 + bob, 2);
    star(ctx, cx + 9 + sway, 73 + bob, 2);
  } else {
    star(ctx, cx - 13 - flare * 0.5 + sway, 66 + bob, 2);
    star(ctx, cx + 13 + flare * 0.5 + sway, 62 + bob, 2);
  }

  // legs + boots (stride: one foot forward/lifted, other planted)
  const s = p.legSwing;
  const footL: [number, number] = [cx - 6 + s * 4, ground - Math.max(0, s) * p.legLift * 4];
  const footR: [number, number] = [cx + 6 - s * 4, ground - Math.max(0, -s) * p.legLift * 4];
  if (p.sprawl) { footL[0] = cx - 7; footL[1] = ground; footR[0] = cx + 8; footR[1] = ground - 1; }
  limb(ctx, cx - 5, hipY, footL[0], footL[1] - 4, 6, C.pants);
  limb(ctx, cx + 5, hipY, footR[0], footR[1] - 4, 6, C.pants);
  for (const [fx, fy] of [footL, footR]) {
    poly(ctx, [[fx - 4, fy - 6], [fx + 3, fy - 6], [fx + 5, fy], [fx - 4, fy]], C.boot);
    rect(ctx, fx - 4, fy - 2, 9, 2, C.bootDark);
  }

  if (dir === 'front') {
    // tunic torso
    poly(ctx, [[cx - 9, shoulderY], [cx + 9, shoulderY], [cx + 8, hipY + 4], [cx - 8, hipY + 4]], C.tunic);
    poly(ctx, [[cx - 4, shoulderY + 2], [cx + 4, shoulderY + 2], [cx + 3, hipY], [cx - 3, hipY]], C.shirt, false);
    limb(ctx, cx - 7, shoulderY + 3, cx + 7, hipY - 2, 3, C.leather); // diagonal strap
    rect(ctx, cx - 9, hipY - 3, 18, 4, C.leather);                    // belt
    rect(ctx, cx - 2, hipY - 3, 5, 4, C.gold);
    poly(ctx, [[cx - 8, hipY + 1], [cx + 8, hipY + 1], [cx + 10, hipY + 9], [cx - 10, hipY + 9]], C.tunicDark);
    // satchel
    rect(ctx, cx - 15, hipY - 2, 7, 9, C.leather);
    rect(ctx, cx - 15, hipY - 2, 7, 3, C.capeDark);
    rect(ctx, cx - 13, hipY + 2, 3, 3, C.gold);
  } else {
    // back: cape mantle over shoulders, belt peeking below cape
    poly(ctx, [[cx - 11, shoulderY - 3], [cx + 11, shoulderY - 3],
      [cx + 13, shoulderY + 9], [cx - 13, shoulderY + 9]], C.capeLight);
    star(ctx, cx, shoulderY + 3, 3);
  }
  // shoulder mantle + collar both views
  poly(ctx, [[cx - 12, shoulderY - 2], [cx + 12, shoulderY - 2],
    [cx + 10, shoulderY + 5], [cx - 10, shoulderY + 5]], C.cape);
  rect(ctx, cx - 6, shoulderY - 6, 12, 4, C.capeDark);

  // arms: left swings / sprawls / raises; right holds the staff
  const handL: [number, number] = p.sprawl ? [cx - 19, shoulderY + 12]
    : p.armsUp ? [cx - 16, shoulderY - 13]
    : [cx - 14, shoulderY + 15 + p.armSwing * 3];
  limb(ctx, cx - 10, shoulderY + 2, handL[0], handL[1], 6, C.cape);
  rect(ctx, handL[0] - 3, handL[1] - 2, 6, 6, C.skin);
  const handR: [number, number] = p.sprawl ? [cx + 19, shoulderY + 10]
    : [cx + 14 + p.staffThrust * 4, shoulderY + 13 - p.staffRaise * 17];
  limb(ctx, cx + 10, shoulderY + 2, handR[0], handR[1], 6, C.cape);
  staff(ctx, handR[0], handR[1], p, dir);
  rect(ctx, handR[0] - 3, handR[1] - 2, 6, 6, C.skin);

  // head
  if (dir === 'front') {
    poly(ctx, [[cx - 9, headTop + 8], [cx + 9, headTop + 8], [cx + 8, headTop + 24],
      [cx + 3, headTop + 29], [cx - 3, headTop + 29], [cx - 8, headTop + 24]], C.skin);
    rect(ctx, cx - 11, headTop + 16, 3, 6, C.skinShade); // ears
    rect(ctx, cx + 8, headTop + 16, 3, 6, C.skinShade);
    if (p.eyesClosed) {
      rect(ctx, cx - 7, headTop + 19, 5, 2, C.eyeDark);
      rect(ctx, cx + 3, headTop + 19, 5, 2, C.eyeDark);
    } else {
      rect(ctx, cx - 7, headTop + 16, 4, 7, C.eyeDark);
      rect(ctx, cx + 3, headTop + 16, 4, 7, C.eyeDark);
      rect(ctx, cx - 6, headTop + 18, 3, 4, C.eye);
      rect(ctx, cx + 4, headTop + 18, 3, 4, C.eye);
      rect(ctx, cx - 6, headTop + 17, 2, 2, '#ffffff');
      rect(ctx, cx + 4, headTop + 17, 2, 2, '#ffffff');
    }
    rect(ctx, cx - 9, headTop + 23, 4, 2, C.blush);
    rect(ctx, cx + 6, headTop + 23, 4, 2, C.blush);
    rect(ctx, cx - 2, headTop + 26, 4, 2, '#a85a4a'); // mouth
    hairFront(ctx, cx, headTop);
  } else {
    // back of head: full silver hair mass with spikes
    poly(ctx, [
      [cx - 10, headTop + 26], [cx - 13, headTop + 10], [cx - 9, headTop + 4],
      [cx - 10, headTop - 4], [cx - 3, headTop + 2], [cx, headTop - 6],
      [cx + 4, headTop + 1], [cx + 9, headTop - 4], [cx + 10, headTop + 5],
      [cx + 13, headTop + 10], [cx + 10, headTop + 26], [cx + 5, headTop + 21],
      [cx, headTop + 27], [cx - 5, headTop + 21],
    ], C.hairShade);
    poly(ctx, [[cx - 8, headTop + 4], [cx - 1, headTop], [cx, headTop + 14], [cx - 6, headTop + 16]], C.hair, false);
    poly(ctx, [[cx + 3, headTop + 2], [cx + 9, headTop + 7], [cx + 7, headTop + 18], [cx + 3, headTop + 14]], C.hairDeep, false);
  }
}

function drawSide(ctx: Ctx, p: Pose): void {
  // profile facing +x (mirrored by mesh scale for the other side)
  const cx = 34 + p.lean;
  const ground = 85;
  const bob = p.bob + p.crouch;
  const hipY = 58 + bob;
  const shoulderY = 38 + bob;
  const headTop = 8 + bob;
  const trail = 10 + p.capeFlow * 16; // cape streams behind (-x)

  // trailing star cape
  poly(ctx, [
    [cx - 2, shoulderY - 5], [cx + 7, shoulderY - 2],
    [cx - trail * 0.55, ground - 16 - p.capeFlow * 6],
    [cx - trail, ground - 8 - p.capeFlow * 8],
    [cx - trail * 0.72, ground - 4], [cx - trail * 0.45, ground - 12],
    [cx - 6, ground - 5], [cx - 3, hipY + 6],
  ], C.cape);
  poly(ctx, [[cx - 1, shoulderY], [cx - trail * 0.6, ground - 14],
    [cx - trail * 0.4, ground - 8], [cx - 2, hipY + 4]], C.capeDeep, false);
  star(ctx, cx - trail * 0.45, 56 + bob, 3);
  star(ctx, cx - trail * 0.7, 68 + bob, 2);

  // legs in stride (front leg / back leg)
  const s = p.legSwing;
  const footF: [number, number] = [cx + 3 + s * 9, ground - Math.max(0, s) * p.legLift * 5];
  const footB: [number, number] = [cx - 3 - s * 9, ground - Math.max(0, -s) * p.legLift * 5];
  if (p.sprawl) { footF[0] = cx + 8; footF[1] = ground; footB[0] = cx - 6; footB[1] = ground - 1; }
  limb(ctx, cx - 1, hipY, footB[0], footB[1] - 4, 6, '#3c2f28');
  limb(ctx, cx + 2, hipY, footF[0], footF[1] - 4, 6, C.pants);
  for (const [fx, fy] of [footB, footF]) {
    poly(ctx, [[fx - 3, fy - 6], [fx + 4, fy - 6], [fx + 7, fy], [fx - 3, fy]], C.boot);
    rect(ctx, fx - 3, fy - 2, 10, 2, C.bootDark);
  }

  // torso (profile tunic + mantle)
  poly(ctx, [[cx - 6, shoulderY], [cx + 7, shoulderY], [cx + 6, hipY + 4], [cx - 6, hipY + 4]], C.tunic);
  poly(ctx, [[cx + 2, shoulderY + 2], [cx + 7, shoulderY + 2], [cx + 6, hipY], [cx + 2, hipY]], C.shirt, false);
  rect(ctx, cx - 6, hipY - 3, 13, 4, C.leather);
  rect(ctx, cx + 3, hipY - 3, 4, 4, C.gold);
  poly(ctx, [[cx - 8, shoulderY - 3], [cx + 8, shoulderY - 3],
    [cx + 7, shoulderY + 6], [cx - 7, shoulderY + 6]], C.cape);
  star(ctx, cx - 2, shoulderY + 2, 2);

  // far arm (swings), near arm holds staff ahead
  const handFar: [number, number] = p.sprawl ? [cx - 14, shoulderY + 13]
    : p.armsUp ? [cx - 11, shoulderY - 12]
    : [cx - 4 - p.armSwing * 7, shoulderY + 15];
  limb(ctx, cx - 3, shoulderY + 3, handFar[0], handFar[1], 5, C.capeDark);
  rect(ctx, handFar[0] - 2, handFar[1] - 2, 5, 5, C.skinShade);
  const handNear: [number, number] = p.sprawl ? [cx + 15, shoulderY + 11]
    : [cx + 11 + p.staffThrust * 5, shoulderY + 13 - p.staffRaise * 17];
  limb(ctx, cx + 5, shoulderY + 3, handNear[0], handNear[1], 6, C.cape);
  staff(ctx, handNear[0], handNear[1], p, 'side');
  rect(ctx, handNear[0] - 3, handNear[1] - 2, 6, 6, C.skin);

  // head profile: face, nose, one violet eye, swept-back silver hair
  poly(ctx, [[cx - 7, headTop + 8], [cx + 8, headTop + 8], [cx + 9, headTop + 18],
    [cx + 11, headTop + 21], [cx + 8, headTop + 24], [cx + 4, headTop + 29],
    [cx - 3, headTop + 28], [cx - 7, headTop + 22]], C.skin);
  if (p.eyesClosed) {
    rect(ctx, cx + 3, headTop + 19, 5, 2, C.eyeDark);
  } else {
    rect(ctx, cx + 4, headTop + 16, 4, 7, C.eyeDark);
    rect(ctx, cx + 5, headTop + 18, 3, 4, C.eye);
    rect(ctx, cx + 5, headTop + 17, 2, 2, '#ffffff');
  }
  rect(ctx, cx + 2, headTop + 23, 4, 2, C.blush);
  poly(ctx, [
    [cx - 10, headTop + 22], [cx - 14, headTop + 12], [cx - 9, headTop + 10],
    [cx - 12, headTop + 1], [cx - 5, headTop + 5], [cx - 4, headTop - 5],
    [cx + 2, headTop + 3], [cx + 7, headTop - 4], [cx + 9, headTop + 5],
    [cx + 13, headTop + 4], [cx + 10, headTop + 12], [cx + 6, headTop + 9],
    [cx + 3, headTop + 14], [cx - 1, headTop + 9], [cx - 4, headTop + 15],
    [cx - 7, headTop + 12],
  ], C.hair);
  poly(ctx, [[cx - 8, headTop + 4], [cx - 1, headTop + 1], [cx, headTop + 9], [cx - 6, headTop + 11]], C.hairLight, false);
  poly(ctx, [[cx - 11, headTop + 14], [cx - 7, headTop + 13], [cx - 8, headTop + 26], [cx - 11, headTop + 22]], C.hairShade);
}

function makeTexture(dir: SpriteDirection, state: PlayerAnimState, frame: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const p = poseFor(state, frame);
  if (dir === 'side') drawSide(ctx, p);
  else drawFrontBack(ctx, dir, p);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface SpriteUpdate {
  speed: number;
  grounded: boolean;
  verticalVelocity: number;
  facing: number;              // radians, atan2(dx, dz) convention
  cameraPosition: THREE.Vector3;
  position: THREE.Vector3;     // ground position (feet, incl. jump height)
  groundOffset: number;        // height above terrain (for blob shadow)
  walkSpeed: number;
  runSpeed: number;
}

/**
 * Billboarded pixel Arin. Owns cast/death timing (same durations and
 * rules as the old rig animator) and picks direction/frame per tick.
 */
export class SpriteArin {
  readonly root = new THREE.Group();
  state: PlayerAnimState = 'idle';
  direction: SpriteDirection = 'back';
  private billboard = new THREE.Group();
  private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private textures = new Map<string, THREE.CanvasTexture>();
  private time = 0;
  private stride = 0;
  private castT = 0;
  private dead = false;
  private deathAmt = 0;
  private landT = 0;
  private wasGrounded = true;
  private lastKey = '';

  constructor() {
    this.root.name = 'arin-vale-pixel-sprite';
    const height = 5.7;
    const width = height * (W / H);
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        transparent: true, alphaTest: 0.35, side: THREE.DoubleSide,
        toneMapped: false,
      }));
    this.mesh.position.y = height / 2;
    this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking, alphaTest: 0.35,
    });
    this.billboard.add(this.mesh);
    this.root.add(this.billboard);
    // soft blob shadow keeps the sprite grounded on the terrain
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.55, 20),
      new THREE.MeshBasicMaterial({
        color: 0x14081c, transparent: true, opacity: 0.34, depthWrite: false,
      }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.04;
    this.shadow.scale.set(1, 0.62, 1);
    this.root.add(this.shadow);
    this.setFrame('back', 'idle', 0);
  }

  get isDead(): boolean { return this.dead; }
  get isCasting(): boolean { return this.castT > 0; }
  get textureCount(): number { return this.textures.size; }

  triggerCast(): void {
    if (!this.dead && this.castT <= 0) this.castT = CAST_DURATION;
  }
  toggleDeath(): boolean {
    this.dead = !this.dead;
    if (this.dead) this.castT = 0;
    return this.dead;
  }

  private setFrame(dir: SpriteDirection, state: PlayerAnimState, frame: number): void {
    const key = `${dir}-${state}-${frame}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    let tex = this.textures.get(key);
    if (!tex) {
      tex = makeTexture(dir, state, frame);
      this.textures.set(key, tex);
    }
    this.mesh.material.map = tex;
    (this.mesh.customDepthMaterial as THREE.MeshDepthMaterial).map = tex;
    this.mesh.material.needsUpdate = true;
  }

  update(dt: number, u: SpriteUpdate): PlayerAnimState {
    this.time += dt;
    if (u.grounded && !this.wasGrounded) this.landT = 0.22;
    this.wasGrounded = u.grounded;
    if (this.landT > 0) this.landT = Math.max(0, this.landT - dt);
    if (this.castT > 0) this.castT = Math.max(0, this.castT - dt);
    this.deathAmt = THREE.MathUtils.damp(this.deathAmt, this.dead ? 1 : 0, 3.6, dt);
    if (!this.dead && this.deathAmt < 0.001) this.deathAmt = 0;
    if (u.grounded && u.speed > 0.4 && !this.dead) {
      this.stride += dt * (1.6 + u.speed * 0.16); // stride cycles / s
    }

    // state (same rules as before: death > cast > air > land > loco)
    this.state = this.dead || this.deathAmt > 0.5 ? 'death'
      : this.castT > 0 ? 'cast'
      : !u.grounded ? (u.verticalVelocity > 1.5 ? 'jump' : 'fall')
      : this.landT > 0.08 ? 'land'
      : u.speed < 0.6 ? 'idle'
      : u.speed <= u.walkSpeed + 1.5 ? 'walk' : 'run';

    // frame within the state
    const n = SPRITE_FRAME_COUNTS[this.state];
    let frame = 0;
    if (this.state === 'idle') frame = Math.floor(this.time * 3.2) % n;
    else if (this.state === 'walk' || this.state === 'run') {
      frame = Math.floor(this.stride * n) % n;
    } else if (this.state === 'cast') {
      frame = Math.min(n - 1, Math.floor((1 - this.castT / CAST_DURATION) * n));
    } else if (this.state === 'death') {
      frame = Math.min(n - 1, Math.floor(this.deathAmt * n));
    } else if (this.state === 'land') {
      frame = this.landT > 0.11 ? 0 : 1;
    } else {
      frame = Math.floor(this.time * 6) % n; // jump/fall flutter
    }

    // direction from facing vs camera (cylindrical billboard)
    const toCamX = u.cameraPosition.x - u.position.x;
    const toCamZ = u.cameraPosition.z - u.position.z;
    const camLen = Math.hypot(toCamX, toCamZ) || 1;
    const faceX = Math.sin(u.facing);
    const faceZ = Math.cos(u.facing);
    const dot = (faceX * toCamX + faceZ * toCamZ) / camLen;
    const cross = (faceZ * toCamX - faceX * toCamZ) / camLen;
    this.direction = directionForDot(dot);
    this.billboard.rotation.y = Math.atan2(toCamX, toCamZ);
    // mirror the profile so Arin runs the way he faces
    this.mesh.scale.x = this.direction === 'side' && cross < 0 ? -1 : 1;

    // death: fall sideways onto the cape, revive stands back up
    const d = this.deathAmt * this.deathAmt * (3 - 2 * this.deathAmt);
    this.mesh.rotation.z = -d * 1.32;
    this.mesh.position.y = THREE.MathUtils.lerp(2.85, 1.05, d);
    this.mesh.position.x = d * 0.7;

    // blob shadow stays on the terrain while Arin jumps
    this.shadow.position.y = -u.groundOffset + 0.04;
    const shScale = THREE.MathUtils.clamp(1 - u.groundOffset * 0.09, 0.45, 1);
    this.shadow.scale.set(shScale, 0.62 * shScale, 1);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.34 * shScale;

    this.setFrame(this.direction, this.state, frame);
    return this.state;
  }
}
