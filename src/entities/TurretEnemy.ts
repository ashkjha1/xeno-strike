/**
 * TurretEnemy.ts — armored wall/floor turret. Invulnerable while its armor plates are
 * closed. When it spots the player it winds up, opens the plates, tracks the player
 * with yaw + pitch, and fires bursts of glowing shots. Closes when it loses sight.
 */
import * as THREE from 'three';
import { TURRET } from '../config';
import { hasLineOfSight } from '../engine/Collision';
import { boxMesh, uniqueBoxMesh, uniqueMaterial } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

type TurretState = 'closed' | 'opening' | 'open' | 'closing';

const DEG = Math.PI / 180;
const HEAD_Y = 0.95;

export class TurretEnemy extends Enemy3D {
  readonly label = 'turret';
  readonly score = TURRET.score;

  private readonly yawPivot = new THREE.Group();
  private readonly pitchPivot = new THREE.Group();
  private readonly plateL = new THREE.Group();
  private readonly plateR = new THREE.Group();
  private readonly core: THREE.Mesh;
  private readonly muzzleLocal = new THREE.Vector3(0, 0, 0.95);

  private state: TurretState = 'closed';
  /** 0 = fully closed, 1 = fully open. */
  private openProgress = 0;
  private delayTimer = 0;
  private sightTimer = 0;
  private cooldown = 0.6;
  private burstLeft = 0;
  private burstTimer = 0;
  private yaw = 0;
  private pitch = 0;

  private readonly headPos = new THREE.Vector3();
  private readonly targetPos = new THREE.Vector3();
  private readonly shotDir = new THREE.Vector3();
  private readonly muzzleWorld = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(position: THREE.Vector3, yaw: number) {
    super();
    this.hp = TURRET.hp;
    this.group.position.copy(position);
    this.yaw = yaw;

    // Static base
    this.group.add(boxMesh(1.2, 0.7, 1.2, 'turretBody', 0, 0.35, 0));
    // Base detail: skirt plate, corner bolts, hazard stripes, side vents, ammo box
    this.group.add(boxMesh(1.5, 0.12, 1.5, 'steelPlate', 0, 0.06, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) this.group.add(boxMesh(0.12, 0.12, 0.12, 'gunmetal', sx * 0.66, 0.16, sz * 0.66));
      this.group.add(boxMesh(0.04, 0.34, 0.6, 'gunmetal', sx * 0.61, 0.38, 0));
      this.group.add(boxMesh(0.04, 0.08, 0.6, 'lampGlow', sx * 0.62, 0.62, 0));
    }
    this.group.add(boxMesh(0.5, 0.3, 0.3, 'steelPlate', 0.45, 0.25, -0.7));
    this.group.add(boxMesh(1.22, 0.06, 0.04, 'redGlow', 0, 0.68, 0.61));
    this.group.add(this.yawPivot);
    this.yawPivot.position.set(0, HEAD_Y - 0.1, 0);
    this.yawPivot.rotation.y = yaw;

    // Head housing and pitch pivot
    this.yawPivot.add(boxMesh(0.9, 0.5, 0.9, 'turretBody', 0, 0.1, 0));
    this.yawPivot.add(this.pitchPivot);
    this.pitchPivot.position.set(0, 0.2, 0);

    // Armor plates: hinge at the centre line, lift outward when opening.
    const armorL = uniqueBoxMesh(0.42, 0.14, 0.9, 'turretArmor', -0.24, 0.1, 0);
    const armorR = uniqueBoxMesh(0.42, 0.14, 0.9, 'turretArmor', 0.24, 0.1, 0);
    this.plateL.position.set(-0.02, 0.1, 0);
    this.plateR.position.set(0.02, 0.1, 0);
    this.plateL.add(armorL);
    this.plateR.add(armorR);
    this.pitchPivot.add(this.plateL, this.plateR);
    this.flashMaterials.push(armorL.material as THREE.MeshStandardMaterial, armorR.material as THREE.MeshStandardMaterial);

    // Barrel along +Z
    this.pitchPivot.add(boxMesh(0.22, 0.22, 0.9, 'turretBody', 0, 0, 0.45));
    this.pitchPivot.add(boxMesh(0.34, 0.34, 0.3, 'gunmetal', 0, 0, 0.3)); // shroud
    this.pitchPivot.add(boxMesh(0.3, 0.3, 0.08, 'gunmetal', 0, 0, 0.92)); // muzzle brake
    this.pitchPivot.add(boxMesh(0.06, 0.06, 0.4, 'gunmetal', -0.2, -0.08, 0.5)); // side cooling pipes
    this.pitchPivot.add(boxMesh(0.06, 0.06, 0.4, 'gunmetal', 0.2, -0.08, 0.5));

    // Sensor eye on the housing
    this.yawPivot.add(boxMesh(0.2, 0.06, 0.04, 'redGlow', 0, 0.3, 0.46));
    this.yawPivot.add(boxMesh(0.06, 0.3, 0.06, 'gunmetal', -0.35, 0.5, -0.3)); // antenna

    // Glowing core, visible when the plates are open
    this.core = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), uniqueMaterial('turretCore'));
    this.core.position.set(0, 0.2, 0.15);
    this.core.scale.set(0.001, 0.001, 0.001);
    this.pitchPivot.add(this.core);

    this.updateHitbox();
  }

  override get vulnerable(): boolean {
    return this.openProgress > 0.9;
  }

  updateHitbox(): void {
    const p = this.group.position;
    const [hx, hy, hz] = TURRET.halfExtents;
    this.hitbox.min.set(p.x - hx, p.y + 0.4, p.z - hz);
    this.hitbox.max.set(p.x + hx, p.y + 0.4 + hy * 2, p.z + hz);
  }

  takeDamage(amount: number, _point: THREE.Vector3): DamageResult {
    if (!this.vulnerable) return 'blocked';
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

    const player = world.player;
    player.centre(this.targetPos);
    this.headPos.copy(this.group.position).add(this.tmp.set(0, HEAD_Y, 0));
    const dist = this.headPos.distanceTo(this.targetPos);
    const sees = player.alive
      && dist < TURRET.detectRange
      && hasLineOfSight(this.headPos, this.targetPos, world.colliders, this.scratchDir);

    if (sees) this.sightTimer = TURRET.loseSightTime;
    else this.sightTimer -= dt;

    // --- Armor state machine ---
    if (this.state === 'closed' && sees) {
      this.state = 'opening';
      this.delayTimer = TURRET.openDelay;
      world.sfx.play('turretOpen');
    }
    if (this.state === 'opening') {
      this.delayTimer -= dt;
      if (this.delayTimer <= 0) {
        this.openProgress = Math.min(1, this.openProgress + dt / TURRET.openTime);
        if (this.openProgress >= 1) {
          this.state = 'open';
          this.cooldown = 0.25;
        }
      }
    }
    if (this.state === 'open' && this.sightTimer <= 0) this.state = 'closing';
    if (this.state === 'closing') {
      this.openProgress = Math.max(0, this.openProgress - dt / TURRET.closeTime);
      this.burstLeft = 0;
      if (this.openProgress <= 0) this.state = 'closed';
      else if (sees) this.state = 'opening';
    }

    // --- Tracking (only when armor is at least half open) ---
    if (this.openProgress > 0.5 && sees) this.track(dt);

    // --- Fire bursts once fully open ---
    if (this.state === 'open' && sees) {
      this.cooldown -= dt;
      if (this.burstLeft === 0 && this.cooldown <= 0) {
        this.burstLeft = TURRET.burstCount;
        this.burstTimer = 0;
        this.cooldown = TURRET.cooldown * world.diff.cooldown;
      }
      if (this.burstLeft > 0) {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this.fire(world);
          this.burstLeft--;
          this.burstTimer = TURRET.burstInterval;
        }
      }
    }

    this.applyVisuals();
  }

  private track(dt: number): void {
    const dx = this.targetPos.x - this.headPos.x;
    const dy = this.targetPos.y - this.headPos.y;
    const dz = this.targetPos.z - this.headPos.z;
    const desiredYaw = Math.atan2(dx, dz);
    const desiredPitch = THREE.MathUtils.clamp(
      Math.atan2(dy, Math.hypot(dx, dz)),
      -TURRET.maxPitchDeg * DEG,
      TURRET.maxPitchDeg * DEG,
    );
    let diff = desiredYaw - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const maxStep = TURRET.traverseSpeed * dt;
    this.yaw += THREE.MathUtils.clamp(diff, -maxStep, maxStep);
    this.pitch += THREE.MathUtils.clamp(desiredPitch - this.pitch, -maxStep, maxStep);
  }

  private fire(world: GameWorld): void {
    this.group.updateMatrixWorld(true);
    this.muzzleWorld.copy(this.muzzleLocal);
    this.pitchPivot.localToWorld(this.muzzleWorld);
    const dist = this.muzzleWorld.distanceTo(this.targetPos);
    const err = Math.tan(TURRET.aimErrorDeg * DEG) * dist;
    this.shotDir.set(
      this.targetPos.x + (Math.random() * 2 - 1) * err - this.muzzleWorld.x,
      this.targetPos.y + (Math.random() * 2 - 1) * err - this.muzzleWorld.y,
      this.targetPos.z + (Math.random() * 2 - 1) * err - this.muzzleWorld.z,
    ).normalize();
    world.projectiles.spawnEnemyShot(this.muzzleWorld.clone(), this.shotDir.clone(), TURRET.shotDamage);
    world.sfx.play('enemyShot');
  }

  /** Map the armor state onto the model: plate hinge angle and core glow. */
  private applyVisuals(): void {
    const t = this.openProgress;
    this.yawPivot.rotation.y = this.yaw;
    this.pitchPivot.rotation.x = -this.pitch;
    this.plateL.rotation.z = -t * 1.3;
    this.plateR.rotation.z = t * 1.3;
    const s = Math.max(0.001, t);
    this.core.scale.set(s, s, s);
    const mat = this.core.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = 0.1 + t * 1.2;
  }
}
