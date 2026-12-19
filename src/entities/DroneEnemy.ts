/**
 * DroneEnemy.ts — small bomber drone. Hovers above the player in an orbit, flashes red,
 * then dives at where the player was. Touching it is lethal; it destroys itself on contact.
 */
import * as THREE from 'three';
import { DRONE } from '../config';
import { boxMesh, uniqueMaterial } from '../engine/meshUtil';
import { DamageResult, Enemy3D } from './Enemy3D';
import type { GameWorld } from './GameWorld';

type DroneState = 'hover' | 'telegraph' | 'dive' | 'recover';

export class DroneEnemy extends Enemy3D {
  readonly label = 'drone';
  readonly score = DRONE.score;

  private state: DroneState = 'hover';
  private timer = 1 + Math.random() * 1.2;
  private orbit = Math.random() * Math.PI * 2;
  private readonly pos = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private readonly diveTarget = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly rotors: THREE.Mesh[] = [];
  private readonly eyeMat: THREE.MeshStandardMaterial;
  private clock = Math.random() * 10;

  constructor(spawn: THREE.Vector3) {
    super();
    this.hp = DRONE.hp;
    this.pos.copy(spawn);
    this.group.position.copy(spawn);

    const bodyMat = uniqueMaterial('droneBody');
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), bodyMat);
    body.scale.set(1.1, 0.7, 1.1);
    this.flashMaterials.push(bodyMat);
    this.group.add(body);

    this.eyeMat = uniqueMaterial('droneEye');
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), this.eyeMat);
    eye.position.set(0, -0.12, -0.38);
    this.group.add(eye);

    for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]] as const) {
      this.group.add(boxMesh(0.05, 0.3, 0.05, 'gunmetal', x * 0.8, 0.05, z * 0.8));
      const rotor = boxMesh(0.8, 0.02, 0.1, 'gunmetal', x, 0.2, z);
      this.rotors.push(rotor);
      this.group.add(rotor);
    }
    this.updateHitbox();
  }

  updateHitbox(): void {
    const p = this.pos;
    const h = DRONE.halfSize;
    this.hitbox.min.set(p.x - h, p.y - h * 0.8, p.z - h);
    this.hitbox.max.set(p.x + h, p.y + h * 0.8, p.z + h);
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
    for (const r of this.rotors) r.rotation.y += dt * 40;

    const player = world.player;
    const pc = player.centre(this.tmp);
    const dist = Math.hypot(pc.x - this.pos.x, pc.z - this.pos.z);
    const speed = DRONE.speed * world.diff.speed;
    this.eyeMat.emissiveIntensity = 1.2 + Math.sin(this.clock * 6) * 0.3;

    if (!player.alive || dist > DRONE.aggroRange) {
      this.vel.multiplyScalar(0.9);
    } else {
      switch (this.state) {
        case 'hover': {
          this.orbit += dt * 0.9;
          const want = this.tmp.set(
            player.body.position.x + Math.cos(this.orbit) * DRONE.orbitRadius,
            player.body.position.y + DRONE.hoverHeight + Math.sin(this.clock * 2) * 0.4,
            player.body.position.z - 2 + Math.sin(this.orbit) * DRONE.orbitRadius,
          );
          this.steer(want, speed, dt);
          this.timer -= dt;
          if (this.timer <= 0) {
            this.state = 'telegraph';
            this.timer = DRONE.telegraphTime;
            world.sfx.play('uiSelect');
          }
          break;
        }
        case 'telegraph': {
          this.vel.multiplyScalar(0.85);
          this.eyeMat.emissiveIntensity = 2.5 + Math.sin(this.clock * 40);
          this.timer -= dt;
          if (this.timer <= 0) {
            this.state = 'dive';
            this.timer = DRONE.diveMaxTime;
            this.diveTarget.copy(pc);
            this.vel.subVectors(this.diveTarget, this.pos).normalize().multiplyScalar(DRONE.diveSpeed * world.diff.speed);
          }
          break;
        }
        case 'dive': {
          this.timer -= dt;
          const hitSolid = this.pos.y < 0.4;
          if (this.timer <= 0 || hitSolid || this.pos.distanceTo(this.diveTarget) < 0.6) {
            this.state = 'recover';
            this.timer = 1.2;
          }
          break;
        }
        case 'recover': {
          const want = this.tmp.set(this.pos.x, player.body.position.y + DRONE.hoverHeight, this.pos.z);
          this.steer(want, DRONE.recoverSpeed, dt);
          this.timer -= dt;
          if (this.timer <= 0) {
            this.state = 'hover';
            this.timer = DRONE.hoverMin + Math.random() * (DRONE.hoverMax - DRONE.hoverMin);
          }
          break;
        }
      }
    }

    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y < 0.3) this.pos.y = 0.3;
    this.group.position.copy(this.pos);
    // Face the way it moves; bank slightly.
    if (this.vel.lengthSq() > 1) {
      this.group.rotation.y = Math.atan2(-this.vel.x, -this.vel.z);
      this.group.rotation.x = THREE.MathUtils.clamp(this.vel.length() * 0.02, 0, 0.35);
    }
    this.updateHitbox();

    if (world.playerHurtable() && this.hitbox.intersectsBox(player.hitbox)) {
      world.fx.explosion(this.pos, 0.8);
      this.alive = false;
      world.onPlayerTouched(this.label, DRONE.touchDamage, this.group.position);
    }
  }

  /** Accelerate toward a point, capped at `speed`. */
  private steer(target: THREE.Vector3, speed: number, dt: number): void {
    const dx = target.x - this.pos.x;
    const dy = target.y - this.pos.y;
    const dz = target.z - this.pos.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const k = Math.min(1, len / 4);
    const gain = 6 * dt;
    this.vel.x += ((dx / len) * speed * k - this.vel.x) * gain;
    this.vel.y += ((dy / len) * speed * k - this.vel.y) * gain;
    this.vel.z += ((dz / len) * speed * k - this.vel.z) * gain;
  }
}
