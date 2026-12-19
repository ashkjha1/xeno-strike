/**
 * SniperEnemy.ts — stationary elevated marksman. Tracks the player with its rifle,
 * shows a thin red laser sight (the telegraph), then fires a glowing shot. Losing line
 * of sight resets the telegraph, so cover is a real answer.
 */
import * as THREE from 'three';
import { SNIPER } from '../config';
import { hasLineOfSight } from '../engine/Collision';
import { boxMesh, uniqueBoxMesh, uniqueMaterial } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

const DEG = Math.PI / 180;
const HEAD_Y = 1.5;

export class SniperEnemy extends Enemy3D {
  readonly label = 'sniper';
  readonly score = SNIPER.score;

  private readonly yawPivot = new THREE.Group();
  private readonly aimPivot = new THREE.Group();
  private readonly muzzle = new THREE.Object3D();
  private readonly sight: THREE.Mesh;
  private readonly sightMat: THREE.MeshStandardMaterial;

  private yaw: number;
  private pitch = 0;
  private telegraph = 0;
  private cooldown = 0.8;
  private sightPulse = 0;

  private readonly headPos = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  private readonly muzzleWorld = new THREE.Vector3();
  private readonly shotDir = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();

  constructor(position: THREE.Vector3, yaw: number) {
    super();
    this.hp = SNIPER.hp;
    this.group.position.copy(position);
    this.yaw = yaw;

    // Legs and torso (sniper cloth, with flashable materials)
    const torso = uniqueBoxMesh(0.46, 0.62, 0.3, 'sniperCloth', 0, 1.1, 0);
    this.flashMaterials.push(torso.material as THREE.MeshStandardMaterial);
    this.group.add(torso);
    this.group.add(boxMesh(0.36, 0.9, 0.26, 'playerPants', 0, 0.45, 0));
    this.group.add(boxMesh(0.38, 0.14, 0.36, 'gunmetal', 0, 0.07, 0.04)); // boots
    this.group.add(boxMesh(0.5, 0.1, 0.34, 'gunmetal', 0, 0.8, 0)); // belt
    this.group.add(boxMesh(0.12, 0.14, 0.1, 'gunmetal', -0.2, 0.78, 0.18)); // pouches
    this.group.add(boxMesh(0.12, 0.14, 0.1, 'gunmetal', 0.2, 0.78, 0.18));
    this.group.add(boxMesh(0.34, 0.5, 0.18, 'gunmetal', 0, 1.15, -0.24)); // pack
    this.group.add(boxMesh(0.5, 0.14, 0.34, 'sniperCloth', 0, 1.42, 0)); // shoulder drape
    this.group.add(boxMesh(0.04, 0.5, 0.04, 'gunmetal', 0.14, 1.55, -0.28)); // pack antenna

    // Upper body yaws to track; the rifle pitches inside it.
    this.yawPivot.position.set(0, HEAD_Y - 0.25, 0);
    this.yawPivot.rotation.y = yaw;
    this.group.add(this.yawPivot);

    const head = uniqueBoxMesh(0.26, 0.26, 0.26, 'playerSkin', 0, 0.25, 0);
    const helmet = boxMesh(0.3, 0.12, 0.3, 'sniperCloth', 0, 0.42, 0);
    this.flashMaterials.push(head.material as THREE.MeshStandardMaterial);
    this.yawPivot.add(head, helmet);
    this.yawPivot.add(boxMesh(0.28, 0.08, 0.04, 'redGlow', 0, 0.3, 0.14)); // glowing visor
    this.yawPivot.add(boxMesh(0.3, 0.1, 0.3, 'sniperCloth', 0, 0.1, 0)); // scarf
    this.yawPivot.add(boxMesh(0.34, 0.04, 0.34, 'sniperCloth', 0, 0.5, 0)); // brim

    this.aimPivot.position.set(0, 0.02, 0);
    this.yawPivot.add(this.aimPivot);
    const rifle = new THREE.Group();
    rifle.position.set(0.08, 0, 0.12);
    this.aimPivot.add(rifle);
    rifle.add(boxMesh(0.08, 0.1, 0.5, 'gunmetal', 0, 0, 0.2));
    rifle.add(boxMesh(0.05, 0.05, 0.9, 'gunmetal', 0, 0.02, 0.7));
    rifle.add(boxMesh(0.07, 0.07, 0.12, 'gunmetal', 0, 0.1, 0.3)); // scope
    rifle.add(boxMesh(0.09, 0.09, 0.3, 'gunmetal', 0, 0.1, 0.3)); // scope tube
    rifle.add(boxMesh(0.07, 0.07, 0.02, 'redGlow', 0, 0.1, 0.46)); // lens glint
    rifle.add(boxMesh(0.06, 0.14, 0.2, 'gunmetal', 0, -0.1, 0.0)); // grip / stock
    rifle.add(boxMesh(0.09, 0.09, 0.14, 'gunmetal', 0, 0.02, 1.15)); // muzzle brake
    rifle.add(boxMesh(0.03, 0.3, 0.03, 'gunmetal', -0.05, -0.15, 0.8)); // bipod
    rifle.add(boxMesh(0.03, 0.3, 0.03, 'gunmetal', 0.05, -0.15, 0.8));
    this.muzzle.position.set(0, 0.02, 1.2);
    rifle.add(this.muzzle);

    // Telegraph laser sight, drawn in the group's local space (the group has no rotation).
    this.sightMat = uniqueMaterial('sniperSight');
    this.sight = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 4), this.sightMat);
    this.sight.geometry.rotateX(Math.PI / 2);
    this.sight.visible = false;
    this.group.add(this.sight);

    this.updateHitbox();
  }

  updateHitbox(): void {
    const p = this.group.position;
    const h = SNIPER.halfWidth;
    this.hitbox.min.set(p.x - h, p.y, p.z - h);
    this.hitbox.max.set(p.x + h, p.y + SNIPER.height, p.z + h);
  }

  takeDamage(amount: number, _point: THREE.Vector3): DamageResult {
    this.hp -= amount;
    this.flash();
    if (this.hp <= 0) {
      this.alive = false;
      return 'killed';
    }
    return 'hurt';
  }

  update(dt: number, world: GameWorld): void {
    if (!this.alive) return;
    this.tickFlash(dt);
    this.cooldown -= dt;

    const player = world.player;
    player.centre(this.targetPos);
    this.headPos.copy(this.group.position).add(this.tmpHead.set(0, HEAD_Y, 0));
    const dist = this.headPos.distanceTo(this.targetPos);
    const sees = player.alive
      && dist < SNIPER.detectRange
      && hasLineOfSight(this.headPos, this.targetPos, world.colliders, this.scratchDir);

    if (!sees) {
      this.telegraph = Math.max(0, this.telegraph - dt * 2);
      this.sight.visible = false;
      return;
    }

    this.track(dt);
    this.group.updateMatrixWorld(true);
    this.muzzle.getWorldPosition(this.muzzleWorld);

    // Telegraph: the sight appears, pulses, and thickens as the shot charges.
    if (this.telegraph === 0) world.sfx.play('uiSelect');
    this.telegraph += dt;
    this.sightPulse += dt;
    this.drawSight();

    if (this.telegraph >= SNIPER.telegraphTime && this.cooldown <= 0) {
      this.fire(world);
      this.telegraph = 0;
      this.cooldown = SNIPER.cooldown * world.diff.cooldown;
    }
  }

  private readonly tmpHead = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();

  private track(dt: number): void {
    const dx = this.targetPos.x - this.headPos.x;
    const dy = this.targetPos.y - this.headPos.y;
    const dz = this.targetPos.z - this.headPos.z;
    const desiredYaw = Math.atan2(dx, dz);
    const desiredPitch = THREE.MathUtils.clamp(
      Math.atan2(dy, Math.hypot(dx, dz)),
      -SNIPER.maxPitchDeg * DEG,
      SNIPER.maxPitchDeg * DEG,
    );
    let diff = desiredYaw - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const maxStep = SNIPER.traverseSpeed * dt;
    this.yaw += THREE.MathUtils.clamp(diff, -maxStep, maxStep);
    this.pitch += THREE.MathUtils.clamp(desiredPitch - this.pitch, -maxStep, maxStep);
    this.yawPivot.rotation.y = this.yaw;
    this.aimPivot.rotation.x = -this.pitch;
  }

  /** Red line from the muzzle to the player, with a flicker in opacity and width. */
  private drawSight(): void {
    const len = this.muzzleWorld.distanceTo(this.targetPos);
    this.tmpMid.copy(this.muzzleWorld).lerp(this.targetPos, 0.5);
    // Convert the world midpoint into the group's local space.
    this.sight.position.copy(this.tmpMid).sub(this.group.position);
    this.sight.lookAt(this.targetPos);
    const charge = THREE.MathUtils.clamp(this.telegraph / SNIPER.telegraphTime, 0, 1);
    const flicker = 0.75 + Math.sin(this.sightPulse * 30) * 0.25;
    const thick = 0.6 + charge * 1.4;
    this.sight.scale.set(thick * flicker, thick * flicker, len);
    this.sightMat.opacity = 0.35 + charge * 0.5;
    this.sight.visible = true;
  }

  private fire(world: GameWorld): void {
    const err = Math.tan(SNIPER.aimErrorDeg * DEG) * this.muzzleWorld.distanceTo(this.targetPos);
    this.shotDir.set(
      this.targetPos.x + (Math.random() * 2 - 1) * err - this.muzzleWorld.x,
      this.targetPos.y + (Math.random() * 2 - 1) * err - this.muzzleWorld.y,
      this.targetPos.z + (Math.random() * 2 - 1) * err - this.muzzleWorld.z,
    ).normalize();
    world.projectiles.spawn({
      owner: 'enemy',
      style: 'enemyOrb',
      origin: this.muzzleWorld.clone(),
      dir: this.shotDir.clone(),
      speed: SNIPER.shotSpeed,
      life: SNIPER.shotLife,
      damage: SNIPER.shotDamage,
    });
    world.sfx.play('enemyShot');
  }
}
