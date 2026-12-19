/**
 * BossCore.ts — the stage-end defense core, set into the face of the boss wall.
 *
 * While either guard turret stands, the core is shielded: shots are blocked and only
 * spark off it. Once both guards are destroyed the shield drops and the core fires:
 * a rotating ring of shots every few seconds, plus aimed bursts below half health.
 */
import * as THREE from 'three';
import { BOSS } from '../config';
import { boxMesh, uniqueMaterial } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

export class BossCore extends Enemy3D {
  readonly label = 'boss';
  readonly score = BOSS.score;

  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly core: THREE.Mesh;
  private readonly shield: THREE.Mesh;
  private readonly shieldMat: THREE.MeshStandardMaterial;
  private readonly ribs = new THREE.Group();

  private ringCooldown = 1.6;
  private ringRotation = 0;
  private aimedLeft = 0;
  private aimedTimer = 0;
  private aimedCooldown = 1.2;
  private pulse = 0;

  private readonly centre = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  /** Guard turrets. The core stays shielded while any of them stands. */
  private readonly guards: Enemy3D[];

  constructor(position: THREE.Vector3, guards: Enemy3D[]) {
    super();
    this.hp = BOSS.coreHp;
    this.isBoss = true;
    this.guards = guards;
    this.group.position.copy(position);

    // Socket housing set into the wall face
    this.group.add(boxMesh(2.4, 2.4, 0.3, 'steelPlate', 0, 0, -0.7));
    // Armoured frame, corner clamps, glowing conduits and feed pipes
    this.group.add(boxMesh(3.0, 0.3, 0.5, 'gunmetal', 0, 1.35, -0.55));
    this.group.add(boxMesh(3.0, 0.3, 0.5, 'gunmetal', 0, -1.35, -0.55));
    this.group.add(boxMesh(0.3, 3.0, 0.5, 'gunmetal', -1.35, 0, -0.55));
    this.group.add(boxMesh(0.3, 3.0, 0.5, 'gunmetal', 1.35, 0, -0.55));
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        this.group.add(boxMesh(0.4, 0.4, 0.6, 'steelPlate', sx * 1.4, sy * 1.4, -0.5));
        this.group.add(boxMesh(1.1, 0.07, 0.08, 'bossCore', sx * 0.7, sy * 1.0, -0.5));
        this.group.add(boxMesh(0.07, 1.1, 0.08, 'bossCore', sx * 1.0, sy * 0.7, -0.5));
      }
    }

    // Glowing core
    this.coreMat = uniqueMaterial('bossCore');
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), this.coreMat);
    this.group.add(this.core);
    this.flashMaterials.push(this.coreMat);

    // Bio-mechanical ribs that orbit the core
    for (let i = 0; i < 4; i++) {
      const rib = boxMesh(0.14, 1.9, 0.14, 'gunmetal', 0, 0, 0);
      rib.rotation.z = (i / 4) * Math.PI;
      this.ribs.add(rib);
    }
    this.group.add(this.ribs);
    // Inner focus ring around the core
    const focus = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 6, 28), uniqueMaterial('bossShield'));
    this.group.add(focus);

    // Energy shield, shown while the core is protected
    this.shieldMat = uniqueMaterial('bossShield');
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), this.shieldMat);
    this.group.add(this.shield);

    this.updateHitbox();
  }

  /** Exposed only when both guard turrets are down. */
  override get vulnerable(): boolean {
    return this.guards.every((g) => !g.alive);
  }

  get hpFraction(): number {
    return Math.max(0, this.hp) / BOSS.coreHp;
  }

  updateHitbox(): void {
    const p = this.group.position;
    const h = BOSS.coreHalf;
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
    this.ribs.rotation.z += dt * (exposed ? 1.6 : 0.5);
    this.coreMat.emissiveIntensity = (exposed ? 1.0 : 0.5) + Math.sin(this.pulse * 6) * 0.2;

    if (!exposed || !world.player.alive) return;
    const phase2 = this.hp <= BOSS.coreHp * BOSS.phase2Fraction;

    this.group.getWorldPosition(this.centre);
    if (this.centre.distanceTo(world.player.centre(this.target)) > BOSS.attackRange) return;

    // Ring of shots fanning out toward the player's side of the wall.
    this.ringCooldown -= dt;
    if (this.ringCooldown <= 0) {
      this.fireRing(world);
      this.ringCooldown = BOSS.ringCooldown * world.diff.cooldown;
    }

    // Phase 2: aimed bursts.
    if (phase2) {
      if (this.aimedLeft === 0) {
        this.aimedCooldown -= dt;
        if (this.aimedCooldown <= 0) {
          this.aimedLeft = BOSS.aimedBurst;
          this.aimedTimer = 0;
          this.aimedCooldown = BOSS.aimedCooldown * world.diff.cooldown;
        }
      } else {
        this.aimedTimer -= dt;
        if (this.aimedTimer <= 0) {
          this.fireAimed(world);
          this.aimedLeft--;
          this.aimedTimer = BOSS.aimedInterval;
        }
      }
    }
  }

  /** Front of the core, a little out from the wall. Shots leave from here. */
  private frontPoint(): THREE.Vector3 {
    return this.origin.copy(this.centre).add(this.dir.set(0, 0, 1.0));
  }

  private fireRing(world: GameWorld): void {
    this.frontPoint();
    const n = BOSS.ringShots;
    this.ringRotation += 0.37;
    for (let i = 0; i < n; i++) {
      const a = this.ringRotation + (i / n) * Math.PI * 2;
      const d = new THREE.Vector3(Math.cos(a) * 0.7, Math.sin(a) * 0.7, 1).normalize();
      world.projectiles.spawn({
        owner: 'enemy',
        style: 'enemyOrb',
        origin: this.origin.clone(),
        dir: d,
        speed: BOSS.shotSpeed,
        life: BOSS.shotLife,
        damage: BOSS.ringDamage,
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
      speed: BOSS.shotSpeed,
      life: BOSS.shotLife,
      damage: BOSS.aimedDamage,
    });
    world.sfx.play('enemyShot');
  }
}
