/**
 * SkyBossEnemy.ts — the Sky Carrier. A hovering flagship whose reactor is shielded
 * while either hardpoint turret stands. Once both are down the reactor fires radial
 * fans (plus aimed bursts below half health) and the bays keep launching drones.
 */
import * as THREE from 'three';
import { SKY_BOSS } from '../config';
import { boxMesh, uniqueMaterial } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

export class SkyBossEnemy extends Enemy3D {
  readonly label = 'carrier';
  readonly score = SKY_BOSS.score;

  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly core: THREE.Mesh;
  private readonly shield: THREE.Mesh;
  private readonly shieldMat: THREE.MeshStandardMaterial;
  private readonly ring = new THREE.Group();
  private readonly guards: Enemy3D[];
  private launched: Enemy3D[] = [];

  private fanCooldown = 2.0;
  private fanRotation = 0;
  private aimedLeft = 0;
  private aimedTimer = 0;
  private aimedCooldown = 1.5;
  private droneCooldown = 3.0;
  private pulse = 0;

  private readonly centre = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  constructor(position: THREE.Vector3, guards: Enemy3D[]) {
    super();
    this.hp = SKY_BOSS.coreHp;
    this.isBoss = true;
    this.guards = guards;
    this.group.position.copy(position);

    // Carrier hull sits above and behind the reactor.
    this.group.add(boxMesh(22, 3.2, 14, 'carrierHull', 0, 3.2, -6));
    this.group.add(boxMesh(14, 2.0, 10, 'carrierHull', 0, 5.8, -6));
    this.group.add(boxMesh(6, 1.4, 4, 'carrierHull', 0, 7.3, -4));
    this.group.add(boxMesh(26, 0.5, 4, 'steelPlate', 0, 3.0, -2));
    // Swept wings, cockpit glass, hull stripes, antennae and side cannons
    for (const sx of [-1, 1]) {
      this.group.add(boxMesh(8, 0.4, 5, 'carrierHull', sx * 15, 3.2, -7));
      this.group.add(boxMesh(2.4, 2.2, 0.6, 'steelPlate', sx * 17.5, 4.1, -9));
      this.group.add(boxMesh(1.0, 1.0, 5, 'gunmetal', sx * 12, 2.2, -2.5));
      this.group.add(boxMesh(0.4, 0.4, 0.4, 'redGlow', sx * 12, 2.2, -5.2));
      this.group.add(boxMesh(0.2, 3.4, 0.2, 'gunmetal', sx * 3, 8.8, -4));
      this.group.add(boxMesh(0.3, 0.3, 0.3, 'redGlow', sx * 3, 10.6, -4));
    }
    this.group.add(boxMesh(4.4, 0.7, 1.4, 'carrierGlow', 0, 7.5, -1.9)); // cockpit glass
    this.group.add(boxMesh(22.2, 0.14, 0.5, 'carrierGlow', 0, 4.4, -0.3)); // hull stripe
    this.group.add(boxMesh(22.2, 0.14, 0.5, 'carrierGlow', 0, 2.2, -0.3));
    for (let i = -4; i <= 4; i++) this.group.add(boxMesh(0.5, 0.5, 0.5, 'steelPlate', i * 2.4, 4.9, -12.6)); // rear greebles
    // Glowing bay doors on the underside
    this.group.add(boxMesh(3.2, 0.15, 3.2, 'carrierGlow', -5, 1.55, -6));
    this.group.add(boxMesh(3.2, 0.15, 3.2, 'carrierGlow', 5, 1.55, -6));
    // Engine nacelles
    for (const x of [-9, -3, 3, 9]) {
      this.group.add(boxMesh(1.6, 1.6, 2.4, 'gunmetal', x, 3.2, -13.4));
      this.group.add(boxMesh(1.1, 1.1, 0.3, 'carrierGlow', x, 3.2, -14.7));
    }

    // Reactor core
    this.coreMat = uniqueMaterial('bossCore');
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 18, 14), this.coreMat);
    this.group.add(this.core);
    this.flashMaterials.push(this.coreMat);
    for (let i = 0; i < 4; i++) {
      const rib = boxMesh(0.16, 2.6, 0.16, 'gunmetal', 0, 0, 0);
      rib.rotation.z = (i / 4) * Math.PI;
      this.ring.add(rib);
    }
    this.group.add(this.ring);
    // Reactor collar and focus ring
    this.group.add(boxMesh(3.4, 0.3, 0.8, 'steelPlate', 0, 1.9, -0.4));
    this.group.add(boxMesh(3.4, 0.3, 0.8, 'steelPlate', 0, -1.9, -0.4));
    this.group.add(new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.07, 6, 32), uniqueMaterial('bossShield')));

    this.shieldMat = uniqueMaterial('bossShield');
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 14), this.shieldMat);
    this.group.add(this.shield);

    this.updateHitbox();
  }

  override get vulnerable(): boolean {
    return this.guards.every((g) => !g.alive);
  }

  get hpFraction(): number {
    return Math.max(0, this.hp) / SKY_BOSS.coreHp;
  }

  updateHitbox(): void {
    const p = this.group.position;
    const h = SKY_BOSS.coreHalf;
    this.hitbox.min.set(p.x - h, p.y - h, p.z - h);
    this.hitbox.max.set(p.x + h, p.y + h, p.z + h);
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
    this.pulse += dt;

    const exposed = this.vulnerable;
    this.shield.visible = !exposed;
    this.shieldMat.opacity = 0.25 + Math.sin(this.pulse * 4) * 0.1;
    this.ring.rotation.z += dt * (exposed ? 1.8 : 0.5);
    this.coreMat.emissiveIntensity = (exposed ? 1.1 : 0.5) + Math.sin(this.pulse * 6) * 0.25;
    // The whole carrier drifts a touch; guards are fixed hardpoints so keep it subtle.
    this.core.rotation.y += dt;

    this.group.getWorldPosition(this.centre);
    if (!world.player.alive) return;
    if (this.centre.distanceTo(world.player.centre(this.target)) > SKY_BOSS.attackRange) return;

    const phase2 = this.hp <= SKY_BOSS.coreHp * SKY_BOSS.phase2Fraction;

    // Drone bays: active from the start, faster in phase 2.
    this.launched = this.launched.filter((d) => d.alive);
    this.droneCooldown -= dt;
    if (this.droneCooldown <= 0 && this.launched.length < SKY_BOSS.maxDrones) {
      const side = this.launched.length % 2 === 0 ? -5 : 5;
      const at = { x: this.centre.x + side, y: this.centre.y + 1.2, z: this.centre.z - 6 };
      this.launched.push(world.spawnFlyer('drone', at));
      world.sfx.play('turretOpen');
      this.droneCooldown = SKY_BOSS.droneCooldown * world.diff.cooldown * (phase2 ? 0.55 : 1);
    }

    if (!exposed) return;

    this.fanCooldown -= dt;
    if (this.fanCooldown <= 0) {
      this.fireFan(world);
      this.fanCooldown = SKY_BOSS.fanCooldown * world.diff.cooldown;
    }

    if (phase2) {
      if (this.aimedLeft === 0) {
        this.aimedCooldown -= dt;
        if (this.aimedCooldown <= 0) {
          this.aimedLeft = SKY_BOSS.aimedBurst;
          this.aimedTimer = 0;
          this.aimedCooldown = SKY_BOSS.aimedCooldown * world.diff.cooldown;
        }
      } else {
        this.aimedTimer -= dt;
        if (this.aimedTimer <= 0) {
          this.fireAimed(world);
          this.aimedLeft--;
          this.aimedTimer = SKY_BOSS.aimedInterval;
        }
      }
    }
  }

  private frontPoint(): THREE.Vector3 {
    return this.origin.copy(this.centre).add(this.dir.set(0, 0, 1.6));
  }

  private fireFan(world: GameWorld): void {
    this.frontPoint();
    this.fanRotation += 0.4;
    const n = SKY_BOSS.fanShots;
    for (let i = 0; i < n; i++) {
      const a = this.fanRotation + (i / n) * Math.PI * 2;
      const d = new THREE.Vector3(Math.cos(a) * 0.8, Math.sin(a) * 0.55, 1).normalize();
      world.projectiles.spawn({
        owner: 'enemy',
        style: 'enemyOrb',
        origin: this.origin.clone(),
        dir: d,
        speed: SKY_BOSS.shotSpeed,
        life: SKY_BOSS.shotLife,
        damage: SKY_BOSS.fanDamage,
      });
    }
    world.sfx.play('enemyShot');
  }

  private fireAimed(world: GameWorld): void {
    this.frontPoint();
    world.player.centre(this.target);
    this.dir.subVectors(this.target, this.origin).normalize();
    world.projectiles.spawn({
      owner: 'enemy',
      style: 'enemyOrb',
      origin: this.origin.clone(),
      dir: this.dir.clone(),
      speed: SKY_BOSS.shotSpeed,
      life: SKY_BOSS.shotLife,
      damage: SKY_BOSS.aimedDamage,
    });
    world.sfx.play('enemyShot');
  }
}
