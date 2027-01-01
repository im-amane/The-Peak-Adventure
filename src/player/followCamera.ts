import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { PlayerController } from './playerController';

export interface CameraOccluder { x: number; z: number; radius: number; height: number }

/**
 * Player-follow camera built on the existing OrbitControls: the orbit
 * target is damped toward Arin's head and the camera is translated by
 * the same delta, so the player can still drag to rotate 360° and
 * pinch/scroll to zoom while the camera follows smoothly with no jumps.
 * Terrain clipping is prevented by the caller's ground clamp.
 *
 * Phase 3.1.1 camera rework:
 * - closer default framing (Arin reads clearly, not tiny),
 * - obstruction handling: analytic cylinder occluders (houses, trees,
 *   pines) pull the camera in front of foreground objects so Arin is
 *   never hidden, then smoothly restore the user's chosen distance.
 *   The pull-in is applied only for rendering: the unoccluded position
 *   is restored before OrbitControls sees it, so zoom/orbit state and
 *   the player's chosen distance are never permanently changed.
 */
export class FollowCamera {
  private desired = new THREE.Vector3();
  private delta = new THREE.Vector3();
  private applied = new THREE.Vector3();   // obstruction offset currently on camera
  private occScale = 1;                    // damped pull-in factor (1 = clear)
  private occluders: CameraOccluder[] = [];
  private groundHeight: ((x: number, z: number) => number) | null = null;

  constructor(private camera: THREE.PerspectiveCamera, private controls: OrbitControls) {}

  setOccluders(occluders: CameraOccluder[],
    groundHeight: (x: number, z: number) => number): void {
    this.occluders = occluders;
    this.groundHeight = groundHeight;
  }

  /** Snap behind the player (used when entering play mode). */
  snapTo(player: PlayerController, distance = 21, height = 8.5): void {
    this.clearObstruction();
    this.occScale = 1;
    player.focusPoint(this.desired);
    const behind = new THREE.Vector3(
      Math.sin(player.object.rotation.y), 0, Math.cos(player.object.rotation.y));
    this.camera.position.copy(this.desired)
      .addScaledVector(behind, -distance)
      .add(new THREE.Vector3(0, height, 0));
    this.controls.target.copy(this.desired);
    this.controls.update();
  }

  /** Remove any render-only obstruction offset (world mode / snap). */
  clearObstruction(): void {
    if (this.applied.lengthSq() > 0) {
      this.camera.position.sub(this.applied);
      this.applied.set(0, 0, 0);
    }
  }

  update(dt: number, player: PlayerController): void {
    this.clearObstruction(); // OrbitControls must see the true position
    player.focusPoint(this.desired);
    // damp the target toward Arin; move camera by the identical delta so
    // the user's chosen orbit angle / zoom distance is preserved
    const before = this.delta.copy(this.controls.target);
    this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desired.x, 7, dt);
    this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desired.y, 7, dt);
    this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desired.z, 7, dt);
    this.delta.subVectors(this.controls.target, before);
    this.camera.position.add(this.delta);
  }

  /**
   * Call after controls.update(), before render. Finds the nearest
   * occluder cylinder crossing the target→camera segment and pulls the
   * camera in front of it (damped, so no popping).
   */
  applyObstruction(dt: number): void {
    this.clearObstruction();
    const target = this.controls.target;
    const offset = this.delta.subVectors(this.camera.position, target);
    const dist = offset.length();
    let desiredScale = 1;
    if (dist > 1 && this.groundHeight) {
      // segment in XZ; ignore occluders very close to Arin or the camera
      const ax = target.x, az = target.z;
      const bx = this.camera.position.x, bz = this.camera.position.z;
      const dx = bx - ax, dz = bz - az;
      const lenSq = dx * dx + dz * dz;
      let nearestT = 1;
      for (const o of this.occluders) {
        const t = ((o.x - ax) * dx + (o.z - az) * dz) / lenSq;
        if (t < 0.14 || t > 0.97 || t >= nearestT) continue;
        const px = ax + dx * t - o.x, pz = az + dz * t - o.z;
        if (px * px + pz * pz > o.radius * o.radius) continue;
        const yAt = target.y + (this.camera.position.y - target.y) * t;
        const base = this.groundHeight(o.x, o.z);
        if (yAt < base - 2 || yAt > base + o.height) continue;
        // pull to the occluder's near edge, not its centre
        nearestT = Math.min(nearestT, t - o.radius / Math.sqrt(lenSq));
      }
      if (nearestT < 1) {
        // stop a little before the occluder, but never closer than 7u
        desiredScale = Math.max(7 / dist, nearestT - 0.03);
      }
    }
    // pull in fast, restore gently
    const lambda = desiredScale < this.occScale ? 14 : 5;
    this.occScale = THREE.MathUtils.damp(this.occScale, desiredScale, lambda, dt);
    if (this.occScale < 0.999) {
      const pulled = offset.multiplyScalar(this.occScale).add(target);
      this.applied.subVectors(pulled, this.camera.position);
      this.camera.position.copy(pulled);
    }
  }
}
