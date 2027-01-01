import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { PlayerController } from './playerController';

/**
 * Player-follow camera built on the existing OrbitControls: the orbit
 * target is damped toward Arin's head and the camera is translated by
 * the same delta, so the player can still drag to rotate 360° and
 * pinch/scroll to zoom while the camera follows smoothly with no jumps.
 * Terrain clipping is prevented by the caller's ground clamp.
 */
export class FollowCamera {
  private desired = new THREE.Vector3();
  private delta = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera, private controls: OrbitControls) {}

  /** Snap behind the player (used when entering play mode). */
  snapTo(player: PlayerController, distance = 30, height = 13): void {
    player.focusPoint(this.desired);
    const behind = new THREE.Vector3(
      Math.sin(player.object.rotation.y), 0, Math.cos(player.object.rotation.y));
    this.camera.position.copy(this.desired)
      .addScaledVector(behind, -distance)
      .add(new THREE.Vector3(0, height, 0));
    this.controls.target.copy(this.desired);
    this.controls.update();
  }

  update(dt: number, player: PlayerController): void {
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
}
