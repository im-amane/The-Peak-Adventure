import * as THREE from 'three';
import type { ArinRig } from './character';

export type PlayerAnimState =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land' | 'cast' | 'death';

const CAST_DURATION = 1.15;   // seconds: raise staff -> thrust -> recover
const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Reusable delta-time animation state system for Arin's articulated rig.
 * Poses are blended through damped parameters (locomotion 0=idle,
 * 1=walk, 2=run; air 0=grounded, 1=airborne) so transitions never snap.
 * Mage states: cast (staff raise + Prism burst) and death (fall back,
 * cape spread, stays down until revive). The right arm holds the staff
 * upright while walking/running/idle, like the reference mage.
 */
export class ArinAnimator {
  state: PlayerAnimState = 'idle';
  private phase = 0;          // stride phase, advanced by ground speed
  private time = 0;
  private loco = 0;           // damped locomotion blend
  private air = 0;            // damped airborne blend
  private landT = 0;          // landing squash timer (seconds remaining)
  private wasGrounded = true;
  private castT = 0;          // seconds remaining in the cast
  private dead = false;
  private deathAmt = 0;       // damped 0 alive -> 1 fully fallen

  get isDead(): boolean { return this.dead; }
  get isCasting(): boolean { return this.castT > 0; }

  triggerCast(): void {
    if (!this.dead && this.castT <= 0) this.castT = CAST_DURATION;
  }
  toggleDeath(): boolean {
    this.dead = !this.dead;
    if (this.dead) this.castT = 0;
    return this.dead;
  }
  revive(): void { this.dead = false; }

  /** speed = horizontal speed (u/s); walkSpeed/runSpeed for blend targets. */
  update(rig: ArinRig, dt: number, speed: number, grounded: boolean,
    verticalVelocity: number, walkSpeed: number, runSpeed: number): PlayerAnimState {
    this.time += dt;
    const t = this.time;

    if (grounded && !this.wasGrounded) this.landT = 0.22; // touchdown
    this.wasGrounded = grounded;
    if (this.landT > 0) this.landT = Math.max(0, this.landT - dt);
    if (this.castT > 0) this.castT = Math.max(0, this.castT - dt);
    this.deathAmt = THREE.MathUtils.damp(this.deathAmt, this.dead ? 1 : 0, 3.4, dt);
    if (!this.dead && this.deathAmt < 0.001) this.deathAmt = 0;
    const death = smooth(0, 1, this.deathAmt);

    // cast envelope: raise (0-.35), hold/thrust (.45-.7), recover (.75-1)
    const castPhase = this.castT > 0 ? 1 - this.castT / CAST_DURATION : 0;
    const castAmt = this.castT > 0 ? Math.sin(castPhase * Math.PI) : 0;
    const raise = smooth(0, 0.35, castPhase) * (1 - smooth(0.45, 0.7, castPhase));
    const thrust = smooth(0.45, 0.68, castPhase) * (1 - smooth(0.78, 1, castPhase));

    const locoTarget = !grounded ? this.loco
      : speed < 0.6 ? 0
      : speed <= walkSpeed + 1.5 ? THREE.MathUtils.mapLinear(speed, 0.6, walkSpeed, 0.25, 1)
      : THREE.MathUtils.mapLinear(speed, walkSpeed, runSpeed, 1, 2);
    const damp = (cur: number, target: number, lambda: number) =>
      THREE.MathUtils.damp(cur, target, lambda, dt);
    this.loco = damp(this.loco, THREE.MathUtils.clamp(locoTarget, 0, 2), 9);
    this.air = damp(this.air, grounded ? 0 : 1, grounded ? 14 : 7);

    if (grounded && speed > 0.4) this.phase += dt * (2.2 + speed * 0.42);
    const ph = this.phase;
    const locoAmt = Math.min(this.loco, 1) * (1 - death);
    const runAmt = Math.max(0, this.loco - 1) * (1 - death);
    const swing = (0.55 + runAmt * 0.4) * locoAmt;
    const air = this.air * (1 - death);
    const land = this.landT > 0 ? Math.sin((this.landT / 0.22) * Math.PI) : 0;

    const sinL = Math.sin(ph), sinR = Math.sin(ph + Math.PI);
    const idleBreathe = Math.sin(t * 1.9) * (1 - locoAmt) * (1 - air) * (1 - death);

    // ---- legs: alternating swing, knee bend on swing-through ----
    const legPose = (sin: number) => ({
      thigh: -sin * swing,
      shin: Math.max(0, -Math.cos(ph + (sin === sinL ? 0 : Math.PI))) * (0.75 + runAmt * 0.55) * locoAmt,
    });
    const poseL = legPose(sinL), poseR = legPose(sinR);
    const falling = !grounded && verticalVelocity < -4;
    const airThighL = falling ? -0.55 : -0.95, airShinL = falling ? 0.5 : 1.25;
    const airThighR = falling ? 0.45 : 0.55, airShinR = falling ? 0.35 : 0.7;
    rig.thighL.rotation.x = THREE.MathUtils.lerp(poseL.thigh, airThighL, air) + land * 0.35;
    rig.thighR.rotation.x = THREE.MathUtils.lerp(poseR.thigh, airThighR, air) + land * 0.3;
    rig.shinL.rotation.x = THREE.MathUtils.lerp(poseL.shin, airShinL, air) + land * 0.55;
    rig.shinR.rotation.x = THREE.MathUtils.lerp(poseR.shin, airShinR, air) + land * 0.45;
    rig.footL.rotation.x = THREE.MathUtils.lerp(-poseL.thigh * 0.45, 0.5, air) - land * 0.2;
    rig.footR.rotation.x = THREE.MathUtils.lerp(-poseR.thigh * 0.45, 0.65, air) - land * 0.2;
    // death: legs settle straight with a slight bend
    rig.thighL.rotation.x = THREE.MathUtils.lerp(rig.thighL.rotation.x, -0.12, death);
    rig.thighR.rotation.x = THREE.MathUtils.lerp(rig.thighR.rotation.x, 0.08, death);
    rig.shinL.rotation.x = THREE.MathUtils.lerp(rig.shinL.rotation.x, 0.18, death);
    rig.shinR.rotation.x = THREE.MathUtils.lerp(rig.shinR.rotation.x, 0.05, death);

    // ---- arms: left swings opposite the legs; right holds the staff ----
    const armSwing = swing * 0.82;
    rig.upperArmL.rotation.x = THREE.MathUtils.lerp(sinL * armSwing, falling ? -2.5 : -1.7, air);
    rig.upperArmR.rotation.x = THREE.MathUtils.lerp(sinR * armSwing, falling ? -2.2 : -1.35, air);
    rig.upperArmL.rotation.z = 0.14 + air * 0.55 + idleBreathe * 0.02;
    rig.upperArmR.rotation.z = -0.14 - air * 0.55 - idleBreathe * 0.02;
    rig.forearmL.rotation.x = THREE.MathUtils.lerp(
      -0.35 - Math.max(0, -sinL) * (0.5 + runAmt * 0.5) * locoAmt, -0.5, air) - land * 0.3;
    rig.forearmR.rotation.x = THREE.MathUtils.lerp(
      -0.35 - Math.max(0, -sinR) * (0.5 + runAmt * 0.5) * locoAmt, -0.35, air) - land * 0.3;
    // staff hold: right arm steadies the staff upright, gentle bob only
    const hold = 0.78 * (1 - air) * (1 - castAmt) * (1 - death);
    if (hold > 0) {
      const bob = Math.sin(ph * 2) * 0.05 * locoAmt + idleBreathe * 0.03;
      rig.upperArmR.rotation.x = THREE.MathUtils.lerp(rig.upperArmR.rotation.x, -0.16 + bob, hold);
      rig.upperArmR.rotation.z = THREE.MathUtils.lerp(rig.upperArmR.rotation.z, -0.3, hold);
      rig.forearmR.rotation.x = THREE.MathUtils.lerp(rig.forearmR.rotation.x, -0.62 + bob, hold);
    }
    // cast: staff arm sweeps overhead then thrusts forward, left arm flares
    if (castAmt > 0) {
      const staffArmX = -2.65 * raise - 1.5 * thrust;
      rig.upperArmR.rotation.x = THREE.MathUtils.lerp(rig.upperArmR.rotation.x,
        staffArmX, Math.max(raise, thrust));
      rig.forearmR.rotation.x = THREE.MathUtils.lerp(rig.forearmR.rotation.x,
        -0.25 * raise - 0.05 * thrust, Math.max(raise, thrust));
      rig.upperArmR.rotation.z = THREE.MathUtils.lerp(rig.upperArmR.rotation.z, -0.35, castAmt);
      rig.upperArmL.rotation.x = THREE.MathUtils.lerp(rig.upperArmL.rotation.x, 0.75, castAmt);
      rig.upperArmL.rotation.z = THREE.MathUtils.lerp(rig.upperArmL.rotation.z, 0.85, castAmt);
      rig.forearmL.rotation.x = THREE.MathUtils.lerp(rig.forearmL.rotation.x, -0.9, castAmt);
    }
    // death: arms sprawl out to the sides
    if (death > 0) {
      rig.upperArmL.rotation.x = THREE.MathUtils.lerp(rig.upperArmL.rotation.x, 0.45, death);
      rig.upperArmR.rotation.x = THREE.MathUtils.lerp(rig.upperArmR.rotation.x, 0.3, death);
      rig.upperArmL.rotation.z = THREE.MathUtils.lerp(rig.upperArmL.rotation.z, 1.25, death);
      rig.upperArmR.rotation.z = THREE.MathUtils.lerp(rig.upperArmR.rotation.z, -1.15, death);
      rig.forearmL.rotation.x = THREE.MathUtils.lerp(rig.forearmL.rotation.x, -0.25, death);
      rig.forearmR.rotation.x = THREE.MathUtils.lerp(rig.forearmR.rotation.x, -0.15, death);
    }

    // ---- body: bob, lean, breathing, landing squash, cast twist, death fall ----
    const bob = Math.abs(Math.cos(ph)) * (0.09 + runAmt * 0.1) * locoAmt;
    rig.hips.position.y = THREE.MathUtils.lerp(
      2.62 + bob - land * 0.34 + idleBreathe * 0.035 + castAmt * 0.12, 0.62, death);
    rig.hips.rotation.x = -1.42 * death;               // fall backward onto the cape
    rig.hips.rotation.z = Math.sin(ph) * 0.045 * locoAmt * (1 - death);
    rig.hips.rotation.y = Math.sin(ph) * 0.09 * locoAmt * (1 - death);
    rig.torso.rotation.x = runAmt * 0.24 + locoAmt * 0.05 - air * 0.12 + land * 0.22
      + idleBreathe * 0.02 - castAmt * 0.1;
    rig.torso.rotation.y = -Math.sin(ph) * 0.11 * locoAmt - castAmt * 0.38;
    rig.torso.scale.y = 1 + idleBreathe * 0.018 - land * 0.06;
    rig.head.rotation.x = -runAmt * 0.14 + air * 0.1 - land * 0.12
      - castAmt * 0.22 + death * 0.45;
    rig.head.rotation.y = Math.sin(t * 0.55) * 0.14 * (1 - locoAmt) * (1 - air) * (1 - death);
    rig.head.rotation.z = Math.sin(ph) * 0.03 * locoAmt + death * 0.3;

    // cape flow: trails behind movement, flares on cast, spreads on death
    rig.cape.rotation.x = 0.16 + locoAmt * (0.3 + runAmt * 0.45) + air * 0.65
      + Math.sin(t * 3.1) * 0.07 + castAmt * 0.5 - death * 0.1;
    rig.cape.rotation.z = Math.sin(t * 2.3 + 1) * 0.09 * (1 - death);

    // Prism on the staff: violet pulse, burst of light while casting
    const prismPulse = 1 + Math.sin(t * 2.6) * 0.08 + castAmt * 0.55;
    rig.prism.rotation.y += dt * (1.6 + castAmt * 6);
    rig.prism.position.y = rig.prismBaseY + Math.sin(t * 2.1) * 0.05;
    rig.prismHalo.position.y = rig.prism.position.y;
    rig.prismHalo.rotation.y -= dt * (1.1 + castAmt * 4);
    rig.prismHalo.scale.set(prismPulse, 1.75 * prismPulse, prismPulse);
    const prismMat = rig.prism.material as THREE.MeshStandardMaterial;
    prismMat.emissiveIntensity = (1.6 + Math.sin(t * 2.6) * 0.45 + castAmt * 3.4) * (1 - death * 0.75);
    prismMat.emissive.setHSL(0.76 + Math.sin(t * 0.7) * 0.02, 0.78, 0.6); // violet, like the reference

    this.state = this.dead || death > 0.5 ? 'death'
      : this.castT > 0 ? 'cast'
      : !grounded
        ? (verticalVelocity > 1.5 ? 'jump' : 'fall')
        : this.landT > 0.08 ? 'land'
        : speed < 0.6 ? 'idle'
        : speed <= walkSpeed + 1.5 ? 'walk' : 'run';
    return this.state;
  }
}
