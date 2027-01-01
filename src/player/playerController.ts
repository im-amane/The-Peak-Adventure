import * as THREE from 'three';
import type { PlayerAnimState } from './animation';
import { SpriteArin } from './spriteCharacter';
import type { TouchControls } from './touchControls';

export interface CircleCollider { x: number; z: number; radius: number }

export interface PlayerOptions {
  spawn: THREE.Vector3;
  /** Facing angle at spawn (radians, atan2(dx, dz) convention). */
  spawnFacing: number;
  groundHeight: (x: number, z: number) => number;
  colliders: CircleCollider[];
  worldRadius: number;
}

export const WALK_SPEED = 13;
export const RUN_SPEED = 25;
const GRAVITY = 58;
const JUMP_VELOCITY = 23;      // ≈ 4.6-unit jump height
const PLAYER_RADIUS = 1.15;

/**
 * Arin Vale movement: camera-relative walk/run with smooth accel/decel,
 * gravity + jump, terrain grounding via the world's terrainHeight(),
 * simple circle-collider push-out for solid village obstacles, and a
 * world-boundary clamp so the player can never leave / fall through.
 */
export class PlayerController {
  readonly sprite: SpriteArin;
  readonly position: THREE.Vector3;   // ground position (feet)
  state: PlayerAnimState = 'idle';
  grounded = true;
  private animator: SpriteArin;
  private velocity = new THREE.Vector3();       // horizontal
  private verticalVelocity = 0;
  private facing: number;
  private opts: PlayerOptions;
  private tmpDir = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpDesired = new THREE.Vector3();

  constructor(opts: PlayerOptions) {
    this.opts = opts;
    this.sprite = new SpriteArin();
    this.animator = this.sprite;
    this.position = opts.spawn.clone();
    this.position.y = opts.groundHeight(this.position.x, this.position.z);
    this.facing = opts.spawnFacing;
    this.sprite.root.position.copy(this.position);
  }

  get object(): THREE.Group { return this.sprite.root; }
  get speed(): number { return Math.hypot(this.velocity.x, this.velocity.z); }
  get dead(): boolean { return this.animator.isDead; }
  get casting(): boolean { return this.animator.isCasting; }
  get facingAngle(): number { return this.facing; }
  forceDeath(): void { if (!this.animator.isDead) this.animator.toggleDeath(); }
  forceRevive(): void { if (this.animator.isDead) this.animator.toggleDeath(); }

  update(dt: number, controls: TouchControls, camera: THREE.Camera): void {
    const input = controls.input;
    // mage actions: DEATH toggles fall/revive, CAST raises the staff
    if (controls.consumeDeath()) controls.setDead(this.animator.toggleDeath());
    if (controls.consumeCast() && this.grounded) this.animator.triggerCast();
    const dead = this.animator.isDead;
    // camera-relative desired direction (project camera forward to ground)
    camera.getWorldDirection(this.tmpDir);
    this.tmpDir.y = 0;
    if (this.tmpDir.lengthSq() < 0.0001) this.tmpDir.set(0, 0, -1);
    this.tmpDir.normalize();
    this.tmpRight.set(-this.tmpDir.z, 0, this.tmpDir.x);
    this.tmpDesired.set(0, 0, 0)
      .addScaledVector(this.tmpDir, input.moveY)
      .addScaledVector(this.tmpRight, input.moveX);
    const hasInput = !dead && input.magnitude > 0.02 && this.tmpDesired.lengthSq() > 0.0001;
    if (hasInput) this.tmpDesired.normalize();

    // magnitude maps walk -> run; smooth acceleration / deceleration
    const targetSpeed = !hasInput ? 0
      : this.animator.isCasting ? WALK_SPEED * 0.35
      : input.magnitude <= 0.65
        ? THREE.MathUtils.lerp(WALK_SPEED * 0.45, WALK_SPEED, input.magnitude / 0.65)
        : THREE.MathUtils.lerp(WALK_SPEED, RUN_SPEED, (input.magnitude - 0.65) / 0.35);
    const aheadY = hasInput ? this.opts.groundHeight(
      this.position.x + this.tmpDesired.x * 3, this.position.z + this.tmpDesired.z * 3) : this.position.y;
    const slopeK = this.grounded ? THREE.MathUtils.clamp(1 - (aheadY - this.position.y) * 0.055, 0.58, 1.12) : 1;
    const accel = this.grounded ? (hasInput ? 7.5 : 10) : 2.2; // less air control
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, this.tmpDesired.x * targetSpeed * slopeK, accel, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, this.tmpDesired.z * targetSpeed * slopeK, accel, dt);
    if (!hasInput && this.speed < 0.08) { this.velocity.x = 0; this.velocity.z = 0; }

    // jump (only from ground) + gravity
    if (controls.consumeJump() && this.grounded && !dead) {
      this.verticalVelocity = JUMP_VELOCITY;
      this.grounded = false;
    }
    if (!this.grounded) this.verticalVelocity -= GRAVITY * dt;

    // integrate + collide
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.resolveColliders();
    const r = Math.hypot(this.position.x, this.position.z);
    if (r > this.opts.worldRadius) {
      this.position.x *= this.opts.worldRadius / r;
      this.position.z *= this.opts.worldRadius / r;
    }
    const groundY = this.opts.groundHeight(this.position.x, this.position.z);
    if (this.grounded) {
      // stick to terrain going up/down slopes; step off a cliff -> fall
      if (this.position.y - groundY > 2.2) {
        this.grounded = false;
        this.verticalVelocity = 0;
      } else {
        this.position.y = groundY;
      }
    }
    if (!this.grounded) {
      this.position.y += this.verticalVelocity * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.verticalVelocity = 0;
        this.grounded = true;
      }
    }

    // face movement direction smoothly (shortest arc)
    if (hasInput && this.speed > 0.8) {
      const targetFacing = Math.atan2(this.velocity.x, this.velocity.z);
      let delta = targetFacing - this.facing;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      this.facing += delta * (1 - Math.exp(-11 * dt));
    }

    this.sprite.root.position.copy(this.position);
    this.state = this.sprite.update(dt, {
      speed: this.speed,
      grounded: this.grounded,
      verticalVelocity: this.verticalVelocity,
      facing: this.facing,
      cameraPosition: camera.position,
      position: this.position,
      groundOffset: Math.max(0, this.position.y - groundY),
      walkSpeed: WALK_SPEED,
      runSpeed: RUN_SPEED,
    });
  }

  private resolveColliders(): void {
    for (const c of this.opts.colliders) {
      const dx = this.position.x - c.x;
      const dz = this.position.z - c.z;
      const minDist = c.radius + PLAYER_RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const d = Math.sqrt(d2);
      this.position.x = c.x + (dx / d) * minDist;
      this.position.z = c.z + (dz / d) * minDist;
    }
  }

  /** Head-height anchor the follow camera targets. */
  focusPoint(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.position.x, this.position.y + 4.4, this.position.z);
  }
}
