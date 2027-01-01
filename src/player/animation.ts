import * as THREE from 'three';
import type { ArinRig } from './character';

export type PlayerAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'land';

/**
 * Reusable delta-time animation state system for Arin's articulated rig.
 * Poses are blended through damped parameters (locomotion 0=idle,
 * 1=walk, 2=run; air 0=grounded, 1=airborne) so transitions never snap.
 */
export class ArinAnimator {
  state: PlayerAnimState = 'idle';
  private phase = 0;          // stride phase, advanced by ground speed
  private time = 0;
  private loco = 0;           // damped locomotion blend
  private air = 0;            // damped airborne blend
  private landT = 0;          // landing squash timer (seconds remaining)
  private wasGrounded = true;

  /** speed = horizontal speed (u/s); walkSpeed/runSpeed for blend targets. */
  update(rig: ArinRig, dt: number, speed: number, grounded: boolean,
    verticalVelocity: number, walkSpeed: number, runSpeed: number): PlayerAnimState {
    this.time += dt;
    const t = this.time;

    if (grounded && !this.wasGrounded) this.landT = 0.22; // touchdown
    this.wasGrounded = grounded;
    if (this.landT > 0) this.landT = Math.max(0, this.landT - dt);

    const locoTarget = !grounded ? this.loco
      : speed < 0.6 ? 0
      : speed <= walkSpeed + 1.5 ? THREE.MathUtils.mapLinear(speed, 0.6, walkSpeed, 0.25, 1)
      : THREE.MathUtils.mapLinear(speed, walkSpeed, runSpeed, 1, 2);
    const damp = (cur: number, target: number, lambda: number) =>
      THREE.MathUtils.damp(cur, target, lambda, dt);
    this.loco = damp(this.loco, THREE.MathUtils.clamp(locoTarget, 0, 2), 9);
    this.air = damp(this.air, grounded ? 0 : 1, grounded ? 14 : 7);

    // stride frequency follows actual speed so feet don't skate badly
    if (grounded && speed > 0.4) this.phase += dt * (2.2 + speed * 0.42);
    const ph = this.phase;
    const locoAmt = Math.min(this.loco, 1);                    // 0..1 swing amount
    const runAmt = Math.max(0, this.loco - 1);                 // extra run exaggeration
    const swing = (0.55 + runAmt * 0.4) * locoAmt;
    const air = this.air;
    const land = this.landT > 0 ? Math.sin((this.landT / 0.22) * Math.PI) : 0;

    const sinL = Math.sin(ph), sinR = Math.sin(ph + Math.PI);
    const idleBreathe = Math.sin(t * 1.9) * (1 - locoAmt) * (1 - air);

    // ---- legs: alternating swing, knee bend on swing-through ----
    const legPose = (sin: number) => ({
      thigh: -sin * swing,
      shin: Math.max(0, -Math.cos(ph + (sin === sinL ? 0 : Math.PI))) * (0.75 + runAmt * 0.55) * locoAmt,
    });
    const poseL = legPose(sinL), poseR = legPose(sinR);
    // airborne pose: front leg tucked, back leg trailing; fall opens up
    const falling = !grounded && verticalVelocity < -4;
    const airThighL = falling ? -0.55 : -0.95, airShinL = falling ? 0.5 : 1.25;
    const airThighR = falling ? 0.45 : 0.55, airShinR = falling ? 0.35 : 0.7;
    rig.thighL.rotation.x = THREE.MathUtils.lerp(poseL.thigh, airThighL, air) + land * 0.35;
    rig.thighR.rotation.x = THREE.MathUtils.lerp(poseR.thigh, airThighR, air) + land * 0.3;
    rig.shinL.rotation.x = THREE.MathUtils.lerp(poseL.shin, airShinL, air) + land * 0.55;
    rig.shinR.rotation.x = THREE.MathUtils.lerp(poseR.shin, airShinR, air) + land * 0.45;
    rig.footL.rotation.x = THREE.MathUtils.lerp(-poseL.thigh * 0.45, 0.5, air) - land * 0.2;
    rig.footR.rotation.x = THREE.MathUtils.lerp(-poseR.thigh * 0.45, 0.65, air) - land * 0.2;

    // ---- arms: opposite swing to legs, elbows bent, raised in air ----
    const armSwing = swing * 0.82;
    rig.upperArmL.rotation.x = THREE.MathUtils.lerp(sinL * armSwing, falling ? -2.5 : -1.7, air);
    rig.upperArmR.rotation.x = THREE.MathUtils.lerp(sinR * armSwing, falling ? -2.2 : -1.35, air);
    rig.upperArmL.rotation.z = 0.14 + air * 0.55 + idleBreathe * 0.02;
    rig.upperArmR.rotation.z = -0.14 - air * 0.55 - idleBreathe * 0.02;
    rig.forearmL.rotation.x = THREE.MathUtils.lerp(
      -0.35 - Math.max(0, -sinL) * (0.5 + runAmt * 0.5) * locoAmt, -0.5, air) - land * 0.3;
    rig.forearmR.rotation.x = THREE.MathUtils.lerp(
      -0.35 - Math.max(0, -sinR) * (0.5 + runAmt * 0.5) * locoAmt, -0.35, air) - land * 0.3;

    // ---- body: bob, lean, breathing, landing squash ----
    const bob = Math.abs(Math.cos(ph)) * (0.09 + runAmt * 0.1) * locoAmt;
    rig.hips.position.y = 2.62 + bob - land * 0.34 + idleBreathe * 0.035;
    rig.hips.rotation.z = Math.sin(ph) * 0.045 * locoAmt;
    rig.hips.rotation.y = Math.sin(ph) * 0.09 * locoAmt;
    rig.torso.rotation.x = runAmt * 0.24 + locoAmt * 0.05 - air * 0.12 + land * 0.22
      + idleBreathe * 0.02;
    rig.torso.rotation.y = -Math.sin(ph) * 0.11 * locoAmt;
    rig.torso.scale.y = 1 + idleBreathe * 0.018 - land * 0.06;
    rig.head.rotation.x = -runAmt * 0.14 + air * 0.1 - land * 0.12;
    rig.head.rotation.y = Math.sin(t * 0.55) * 0.14 * (1 - locoAmt) * (1 - air);
    rig.head.rotation.z = Math.sin(ph) * 0.03 * locoAmt;

    // scarf + Prism idle life
    rig.scarfTail.rotation.x = 0.25 + locoAmt * (0.35 + runAmt * 0.5) + air * 0.7
      + Math.sin(t * 3.1) * 0.12;
    rig.scarfTail.rotation.z = Math.sin(t * 2.3 + 1) * 0.16;
    const prismPulse = 1 + Math.sin(t * 2.6) * 0.1;
    rig.prism.rotation.y += dt * 1.6;
    rig.prism.position.y = 1.18 + Math.sin(t * 2.1) * 0.06;
    rig.prismHalo.position.y = rig.prism.position.y;
    rig.prismHalo.rotation.y -= dt * 1.1;
    rig.prismHalo.scale.set(prismPulse, 1.9 * prismPulse, prismPulse);
    const prismMat = rig.prism.material as THREE.MeshStandardMaterial;
    prismMat.emissiveIntensity = 1.45 + Math.sin(t * 2.6) * 0.5;
    prismMat.emissive.setHSL((t * 0.045) % 1, 0.72, 0.58); // hue-cycling like world Prism

    this.state = !grounded
      ? (verticalVelocity > 1.5 ? 'jump' : 'fall')
      : this.landT > 0.08 ? 'land'
      : speed < 0.6 ? 'idle'
      : speed <= walkSpeed + 1.5 ? 'walk' : 'run';
    return this.state;
  }
}
