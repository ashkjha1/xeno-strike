/**
 * RunnerEnemy.ts — red-uniformed trooper. Sprints at the player, jumps blocks and
 * leaps off ledges toward the player. Touching the player is lethal.
 */
import * as THREE from 'three';
import { GAME, PLAYER, RUNNER } from '../config';
import { Body, bodyBox, createBody, moveBody } from '../engine/Collision';
import { boxMesh, uniqueBoxMesh } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

export class RunnerEnemy extends Enemy3D {
  readonly label = 'runner';
  readonly score = RUNNER.score;
  readonly body: Body = createBody(RUNNER.halfWidth, RUNNER.height);

  private jumpCooldown = 0;
  private sidestepTimer = 0;
  private sidestepSign = 1;
  private walkPhase = Math.random() * Math.PI * 2;
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();

  constructor(spawn: THREE.Vector3) {
    super();
    this.hp = RUNNER.hp;
    this.body.position.copy(spawn);
    this.buildModel();
    this.group.position.copy(spawn);
    this.updateHitbox();
  }

  private buildModel(): void {
    const body = uniqueBoxMesh(0.42, 0.62, 0.28, 'runnerUniform', 0, 1.0, 0);
    const pants = boxMesh(0.36, 0.2, 0.26, 'runnerPants', 0, 0.7, 0);
    const head = uniqueBoxMesh(0.26, 0.26, 0.26, 'playerSkin', 0, 1.45, 0);
    const helmet = uniqueBoxMesh(0.32, 0.14, 0.32, 'runnerHelmet', 0, 1.6, 0);
    this.flashMaterials.push(
      body.material as THREE.MeshStandardMaterial,
      head.material as THREE.MeshStandardMaterial,
    );
    this.group.add(body, pants, head, helmet);
    // Armour plates, shoulder guards and glowing eyes
    this.group.add(boxMesh(0.36, 0.32, 0.05, 'turretArmor', 0, 1.02, -0.16));
    this.group.add(boxMesh(0.16, 0.1, 0.2, 'runnerHelmet', -0.27, 1.34, 0));
    this.group.add(boxMesh(0.16, 0.1, 0.2, 'runnerHelmet', 0.27, 1.34, 0));
    this.group.add(boxMesh(0.2, 0.05, 0.02, 'droneEye', 0, 1.47, -0.135));
    this.group.add(boxMesh(0.3, 0.3, 0.14, 'runnerPants', 0, 1.02, 0.2)); // backpack

    for (const [leg, x] of [[this.legL, -0.1], [this.legR, 0.1]] as const) {
      leg.position.set(x, 0.66, 0);
      leg.add(boxMesh(0.14, 0.62, 0.16, 'runnerPants', 0, -0.31, 0));
      leg.add(boxMesh(0.16, 0.1, 0.22, 'playerBoots', 0, -0.66, -0.03));
      this.group.add(leg);
    }
    for (const [arm, x] of [[this.armL, -0.27], [this.armR, 0.27]] as const) {
      arm.position.set(x, 1.22, 0);
      arm.add(boxMesh(0.12, 0.5, 0.12, 'runnerUniform', 0, -0.25, 0));
      this.group.add(arm);
    }
    // Rifle held out front
    this.armR.rotation.x = -0.4;
    this.armL.rotation.x = -0.4;
    this.group.add(boxMesh(0.07, 0.07, 0.6, 'gunmetal', 0, 1.0, -0.3));
  }

  updateHitbox(): void {
    bodyBox(this.body.position, RUNNER.halfWidth, RUNNER.height, this.hitbox);
  }

  update(dt: number, world: GameWorld): void {
    if (!this.alive) return;
    this.tickFlash(dt);
    this.jumpCooldown -= dt;

    const speed = RUNNER.speed * world.diff.speed;
    const player = world.player;
    const p = player.body.position;
    const dx = p.x - this.body.position.x;
    const dz = p.z - this.body.position.z;
    const dy = p.y - this.body.position.y;
    const dist = Math.hypot(dx, dz);

    // --- Chase on the flat plane ---
    if (dist < RUNNER.aggroRadius && player.alive && dist > 0.5) {
      const nx = dx / dist;
      const nz = dz / dist;
      // Blocked by a wall: slide sideways around it for a moment instead of pinning against it.
      if (this.body.hitWall && this.body.grounded && this.sidestepTimer <= 0) {
        this.sidestepTimer = RUNNER.sidestepSeconds;
        this.sidestepSign = Math.random() < 0.5 ? 1 : -1;
      }
      if (this.sidestepTimer > 0) {
        this.sidestepTimer -= dt;
        const s = speed * this.sidestepSign;
        this.body.velocity.x = -nz * s + nx * speed * 0.3;
        this.body.velocity.z = nx * s + nz * speed * 0.3;
      } else {
        this.body.velocity.x = nx * speed;
        this.body.velocity.z = nz * speed;
      }
      this.group.rotation.y = Math.atan2(-dx, -dz);
    } else {
      this.body.velocity.x *= 0.85;
      this.body.velocity.z *= 0.85;
    }

    // --- Jumps: over blocks, up onto ledges, and off ledges toward the player ---
    if (this.body.grounded && this.jumpCooldown <= 0) {
      const leapOff = dist < RUNNER.leapRange && dy < -RUNNER.leapBelowHeight;
      const hopUp = dy > 1.0 && dist < 10;
      const blocked = this.body.hitWall && dist > 1;
      if (leapOff || hopUp || blocked) {
        this.body.velocity.y = RUNNER.jumpVelocity;
        this.jumpCooldown = RUNNER.jumpCooldown;
      }
    }

    // --- Physics ---
    this.body.velocity.y = Math.max(this.body.velocity.y - PLAYER.gravity * dt, -PLAYER.maxFallSpeed);
    moveBody(this.body, dt, world.colliders);
    this.group.position.copy(this.body.position);
    this.updateHitbox();

    if (this.body.position.y < GAME.killPlaneY) {
      this.alive = false;
      return;
    }

    // --- Animation: run cycle while grounded, legs tuck in the air ---
    if (this.body.grounded) {
      this.walkPhase += dt * 12;
      const s = Math.sin(this.walkPhase) * 0.9;
      this.legL.rotation.x = s;
      this.legR.rotation.x = -s;
      this.armL.rotation.x = -0.4 + Math.sin(this.walkPhase) * 0.1;
    } else {
      this.legL.rotation.x = -0.6;
      this.legR.rotation.x = -0.6;
    }

    // --- Contact is lethal to the player ---
    if (player.alive && world.playerHurtable() && this.hitbox.intersectsBox(player.hitbox)) {
      world.onPlayerTouched(this.label, RUNNER.touchDamage, this.group.position);
    }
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
}
