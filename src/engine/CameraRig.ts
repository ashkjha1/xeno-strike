/**
 * CameraRig.ts — over-the-shoulder third-person camera.
 * Mouse drives yaw/pitch; the camera pulls in when walls are between it and the player.
 */
import * as THREE from 'three';
import { CAMERA, PLAYER } from '../config';
import { Settings } from './Settings';
import { Collider, raycastSolids } from './Collision';

const DEG = Math.PI / 180;

export class CameraRig {
  /** Yaw 0 looks down -Z (the direction the level runs). */
  yaw = 0;
  /** Positive pitch looks up. */
  pitch = 0.1;

  private pivot = new THREE.Vector3();
  private initialised = false;
  private currentDistance: number = CAMERA.distance;
  private trauma = 0;
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpDesired = new THREE.Vector3();
  private readonly ray = new THREE.Vector3();

  constructor(readonly camera: THREE.PerspectiveCamera) {
    camera.fov = CAMERA.fovDeg;
  }

  /** Mouse look. dx/dy are raw pixel deltas. */
  look(dx: number, dy: number): void {
    const sens = PLAYER.mouseSensitivity * Settings.sensitivity;
    this.yaw -= dx * sens;
    const invert = PLAYER.invertY ? -1 : 1;
    this.pitch += invert * -dy * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch, PLAYER.minPitchDeg * DEG, PLAYER.maxPitchDeg * DEG);
  }

  /** Flat forward vector (ignores pitch). */
  forwardFlat(out: THREE.Vector3): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  /** Flat right vector (ignores pitch). */
  rightFlat(out: THREE.Vector3): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** Full look direction including pitch. */
  viewDirection(out: THREE.Vector3): THREE.Vector3 {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  /** Add camera shake (trauma 0..1). */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Snap instantly behind the player (used on spawn and respawn). */
  snapTo(feet: THREE.Vector3, crouched: boolean): void {
    this.initialised = false;
    this.update(0, feet, crouched, []);
  }

  update(dt: number, feet: THREE.Vector3, crouched: boolean, colliders: readonly Collider[]): void {
    const pivotHeight = crouched ? CAMERA.pivotHeightCrouch : CAMERA.pivotHeightStand;
    const right = this.rightFlat(this.tmpRight);
    const desiredPivot = this.tmpDesired.set(
      feet.x + right.x * CAMERA.shoulderOffset,
      feet.y + pivotHeight,
      feet.z + right.z * CAMERA.shoulderOffset,
    );

    if (!this.initialised) {
      this.pivot.copy(desiredPivot);
      this.currentDistance = CAMERA.distance;
      this.initialised = true;
    } else {
      const k = 1 - Math.exp(-CAMERA.followStiffness * dt);
      this.pivot.lerp(desiredPivot, k);
    }

    const dir = this.viewDirection(this.tmpDir);

    // Pull the camera in when a wall sits between the pivot and the wanted position.
    this.ray.copy(dir).multiplyScalar(-1);
    let wantDistance: number = CAMERA.distance;
    const hit = raycastSolids(this.pivot, this.ray, CAMERA.distance, colliders);
    if (hit) {
      wantDistance = Math.max(CAMERA.minDistance, hit.distance - CAMERA.collisionPadding);
    }
    const dk = 1 - Math.exp(-(hit ? 30 : 6) * dt);
    this.currentDistance += (wantDistance - this.currentDistance) * dk;

    this.camera.position.copy(this.pivot).addScaledVector(dir, -this.currentDistance);

    // Shake: squared trauma gives a nice falloff.
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma * CAMERA.shakeMaxOffset;
      this.camera.position.x += (Math.random() * 2 - 1) * s;
      this.camera.position.y += (Math.random() * 2 - 1) * s;
      this.camera.position.z += (Math.random() * 2 - 1) * s;
      this.trauma = Math.max(0, this.trauma - CAMERA.shakeDecayPerSec * dt);
    }

    this.camera.lookAt(
      this.pivot.x + dir.x * 60,
      this.pivot.y + dir.y * 60,
      this.pivot.z + dir.z * 60,
    );
    this.camera.updateMatrixWorld();
  }
}
