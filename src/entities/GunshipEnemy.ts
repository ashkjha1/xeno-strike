/**
 * GunshipEnemy.ts — armoured gunship. Holds station ahead of the player at altitude,
 * strafes side to side, and stops to fire telegraphed 3-shot aimed bursts.
 * Drops a shield or extra-life capsule when destroyed.
 */
import * as THREE from 'three';
import { GUNSHIP } from '../config';
import { boxMesh, uniqueMaterial } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

export class GunshipEnemy extends Enemy3D {
  readonly label = 'gunship';
  readonly score = GUNSHIP.score;

  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly muzzle = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly rotor = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly noseMat: THREE.MeshStandardMaterial;
  private clock = Math.random() * 10;
  private cooldown = 1.5;
  private telegraph = 0;
  private burstLeft = 0;
  private burstTimer = 0;

  constructor(spawn: THREE.Vector3) {
    super();
    this.hp = GUNSHIP.hp;
    const r = Math.random();
    this.dropKind = r < 0.2 ? 'health' : r < 0.6 ? 'shield' : r < 0.7 ? 'life' : null;
    this.pos.copy(spawn);
    this.group.position.copy(spawn);

    const hullMat = uniqueMaterial('gunshipHull');
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 3.2), hullMat);
    this.flashMaterials.push(hullMat);
    this.group.add(hull);
    const cockpit = boxMesh(1.0, 0.5, 1.0, 'carrierGlow', 0, 0.35, -1.3);
    this.group.add(cockpit);
    this.noseMat = uniqueMaterial('gunshipAccent');
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.8), this.noseMat);
    nose.position.set(0, -0.35, -1.9);
    this.group.add(nose);
    this.group.add(boxMesh(3.4, 0.14, 0.7, 'gunshipHull', 0, 0.1, 0.3));
    for (const sgn of [-1, 1]) {
      this.group.add(boxMesh(0.4, 0.3, 1.2, 'gunshipHull', sgn * 1.0, -0.2, 0.1)); // side pod
      this.group.add(boxMesh(0.12, 0.12, 0.1, 'gunshipAccent', sgn * 1.0, -0.2, -0.55)); // pod light
      this.group.add(boxMesh(0.3, 0.06, 0.9, 'carrierGlow', sgn * 0.78, 0.05, -0.2)); // hull stripe
    }
    this.group.add(boxMesh(0.25, 0.25, 1.0, 'gunmetal', -1.5, -0.1, -0.4));
    this.group.add(boxMesh(0.25, 0.25, 1.0, 'gunmetal', 1.5, -0.1, -0.4));

    this.tail.position.set(0, 0.1, 1.9);
    this.tail.add(boxMesh(0.2, 0.2, 1.6, 'gunshipHull', 0, 0, 0.7));
    this.tail.add(boxMesh(0.1, 0.9, 0.5, 'gunshipHull', 0, 0.4, 1.4));
    this.group.add(this.tail);

    this.rotor.position.set(0, 0.7, 0);
    this.rotor.add(boxMesh(0.2, 0.2, 0.2, 'gunmetal', 0, 0, 0));
    this.rotor.add(boxMesh(5.2, 0.04, 0.22, 'gunmetal', 0, 0.05, 0));
    this.rotor.add(boxMesh(0.22, 0.04, 5.2, 'gunmetal', 0, 0.05, 0));
    this.group.add(this.rotor);
    this.updateHitbox();
  }

  updateHitbox(): void {
    const [hx, hy, hz] = GUNSHIP.halfExtents;
    const p = this.pos;
    this.hitbox.min.set(p.x - hx, p.y - hy, p.z - hz);
    this.hitbox.max.set(p.x + hx, p.y + hy, p.z + hz);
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
    this.clock += dt;
    this.rotor.rotation.y += dt * 30;

    const player = world.player;
    const pp = player.body.position;
    const dist = Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z);
    const active = player.alive && dist < GUNSHIP.aggroRange;
    const firing = this.burstLeft > 0 || this.telegraph > 0;

    if (active) {
      const zWant = Math.max(world.stageEndZ + 14, pp.z - GUNSHIP.stationAhead);
      const want = this.tmp.set(
        pp.x + Math.sin(this.clock * 0.5) * GUNSHIP.swayAmplitude,
        pp.y + GUNSHIP.altitude + Math.sin(this.clock * 1.3) * 0.5,
        zWant,
      );
      const speed = GUNSHIP.speed * world.diff.speed * (firing ? 0.25 : 1);
      const dx = want.x - this.pos.x;
      const dy = want.y - this.pos.y;
      const dz = want.z - this.pos.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      const k = Math.min(1, len / 5);
      const gain = 3 * dt;
      this.vel.x += ((dx / len) * speed * k - this.vel.x) * gain;
      this.vel.y += ((dy / len) * speed * k - this.vel.y) * gain;
      this.vel.z += ((dz / len) * speed * k - this.vel.z) * gain;

      // Burst logic: cooldown -> telegraph -> three aimed shots.
      if (this.burstLeft === 0) {
        if (this.telegraph > 0) {
          this.telegraph -= dt;
          this.noseMat.emissiveIntensity = 3 + Math.sin(this.clock * 40);
          if (this.telegraph <= 0) {
            this.burstLeft = GUNSHIP.burstCount;
            this.burstTimer = 0;
          }
        } else {
          this.cooldown -= dt;
          if (this.cooldown <= 0) {
            this.telegraph = GUNSHIP.telegraphTime;
            world.sfx.play('uiSelect');
          }
        }
      } else {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this.fire(world);
          this.burstLeft--;
          this.burstTimer = GUNSHIP.burstInterval;
          if (this.burstLeft === 0) this.cooldown = GUNSHIP.burstCooldown * world.diff.cooldown;
        }
      }
    } else {
      this.vel.multiplyScalar(0.92);
    }
    if (this.telegraph <= 0) this.noseMat.emissiveIntensity = 1.2;

    this.pos.addScaledVector(this.vel, dt);
    this.group.position.copy(this.pos);
    // Face the player, bank with sideways speed.
    const yaw = Math.atan2(-(pp.x - this.pos.x), -(pp.z - this.pos.z));
    this.group.rotation.y = yaw;
    this.group.rotation.z = THREE.MathUtils.clamp(-this.vel.x * 0.04, -0.3, 0.3);
    this.group.rotation.x = THREE.MathUtils.clamp(-this.vel.z * 0.02, -0.2, 0.2);
    this.updateHitbox();

    if (player.alive && world.playerHurtable() && this.hitbox.intersectsBox(player.hitbox)) {
      world.onPlayerTouched(this.label, GUNSHIP.touchDamage, this.group.position);
    }
  }

  private fire(world: GameWorld): void {
    this.group.updateMatrixWorld(true);
    this.muzzle.set(0, -0.35, -2.3).applyMatrix4(this.group.matrixWorld);
    world.player.centre(this.aim);
    this.aim.sub(this.muzzle).normalize();
    world.projectiles.spawn({
      owner: 'enemy',
      style: 'enemyOrb',
      origin: this.muzzle.clone(),
      dir: this.aim.clone(),
      speed: GUNSHIP.shotSpeed,
      life: 5,
      damage: GUNSHIP.shotDamage,
    });
    world.sfx.play('enemyShot');
  }
}
