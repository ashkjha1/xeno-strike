/**
 * ProjectileSystem.ts — player and enemy bullets with swept (segment) hit tests,
 * so fast rounds never tunnel through thin walls or enemies.
 */
import * as THREE from 'three';
import { ENEMY_SHOT } from '../config';
import type { Collider } from '../engine/Collision';
import { raycastSolids, rayBox } from '../engine/Collision';
import { material } from '../theme';
import type { Enemy3D } from './Enemy3D';
import type { PowerUp3D } from './PowerUp3D';

export type ProjectileOwner = 'player' | 'enemy';
export type ProjectileStyle = 'bullet' | 'arrow' | 'bolt' | 'fire' | 'enemyOrb';

export interface ProjectileSpec {
  owner: ProjectileOwner;
  style: ProjectileStyle;
  origin: THREE.Vector3;
  /** Normalized direction. */
  dir: THREE.Vector3;
  speed: number;
  life: number;
  damage: number;
  /** Extra enemies passed through (player shots). */
  pierce?: number;
  /** Downward acceleration (m/s²). */
  gravity?: number;
}

export interface ProjectileHost {
  readonly colliders: readonly Collider[];
  readonly enemies: readonly Enemy3D[];
  readonly powerUps: readonly PowerUp3D[];
  /** Hitbox of the player, or null when the player cannot be hit right now. */
  readonly playerHitbox: THREE.Box3 | null;
  onSolidImpact(point: THREE.Vector3, normal: THREE.Vector3, owner: ProjectileOwner): void;
  onEnemyImpact(enemy: Enemy3D, point: THREE.Vector3, damage: number): void;
  onPowerUpImpact(powerUp: PowerUp3D, point: THREE.Vector3): void;
  onPlayerImpact(point: THREE.Vector3, damage: number, from: THREE.Vector3): void;
}

const MAX_PROJECTILES = 200;

class Projectile {
  readonly pos = new THREE.Vector3();
  readonly prev = new THREE.Vector3();
  /** Where the shot was fired from (the shooter), used for the hit indicator. */
  readonly origin = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  life: number;
  readonly owner: ProjectileOwner;
  readonly damage: number;
  pierceLeft: number;
  readonly gravity: number;
  /** Enemies this shot already hit (so a piercing shot never hits one twice). */
  readonly hit = new Set<Enemy3D>();
  readonly style: ProjectileStyle;
  readonly mesh: THREE.Group;
  private core: THREE.Mesh | null = null;
  private age = 0;

  constructor(spec: ProjectileSpec, shared: SharedGeometry) {
    this.owner = spec.owner;
    this.style = spec.style;
    this.damage = spec.damage;
    this.pierceLeft = spec.pierce ?? 0;
    this.gravity = spec.gravity ?? 0;
    this.life = spec.life;
    this.pos.copy(spec.origin);
    this.prev.copy(spec.origin);
    this.origin.copy(spec.origin);
    this.vel.copy(spec.dir).multiplyScalar(spec.speed);
    this.mesh = new THREE.Group();
    this.mesh.position.copy(spec.origin);

    if (spec.style === 'bullet') {
      this.mesh.add(new THREE.Mesh(shared.tracer, material('playerTracer')));
    } else if (spec.style === 'arrow' || spec.style === 'fire') {
      const fire = spec.style === 'fire';
      const shaft = new THREE.Mesh(shared.arrowShaft, material('arrowShaft'));
      const tip = new THREE.Mesh(shared.arrowTip, material(fire ? 'fireGlow' : 'arrowTip'));
      tip.position.z = -0.52;
      const fletch = new THREE.Mesh(shared.fletch, material('arrowFletch'));
      fletch.position.z = 0.44;
      const trail = new THREE.Mesh(shared.trail, material(fire ? 'fireTrail' : 'softTrail'));
      trail.position.z = 0.9;
      this.mesh.add(shaft, tip, fletch, trail);
    } else if (spec.style === 'bolt') {
      const body = new THREE.Mesh(shared.boltBody, material('arrowTip'));
      const tip = new THREE.Mesh(shared.boltTip, material('gunmetal'));
      tip.position.z = -0.5;
      const trail = new THREE.Mesh(shared.trail, material('softTrail'));
      trail.position.z = 0.9;
      this.mesh.add(body, tip, trail);
    } else {
      const outer = new THREE.Mesh(shared.enemyOuter, material('enemyShot'));
      const core = new THREE.Mesh(shared.enemyCore, material('enemyShotCore'));
      this.mesh.add(outer, core);
      this.core = core;
    }
    this.mesh.lookAt(this.pos.clone().add(spec.dir));
  }

  update(dt: number): void {
    this.age += dt;
    this.prev.copy(this.pos);
    if (this.gravity) {
      this.vel.y -= this.gravity * dt;
      // Point the arrow along its flight path.
      this.mesh.lookAt(this.pos.x + this.vel.x, this.pos.y + this.vel.y, this.pos.z + this.vel.z);
    }
    this.pos.addScaledVector(this.vel, dt);
    this.life -= dt;
    this.mesh.position.copy(this.pos);
    if (this.core) {
      // Pulsing core keeps enemy shots unmistakable.
      const s = 0.8 + Math.sin(this.age * 28) * 0.3;
      this.core.scale.setScalar(s);
    }
  }
}

interface SharedGeometry {
  tracer: THREE.BoxGeometry;
  arrowShaft: THREE.BoxGeometry;
  arrowTip: THREE.BoxGeometry;
  fletch: THREE.BoxGeometry;
  trail: THREE.BoxGeometry;
  boltBody: THREE.BoxGeometry;
  boltTip: THREE.BoxGeometry;
  enemyOuter: THREE.SphereGeometry;
  enemyCore: THREE.SphereGeometry;
}

export class ProjectileSystem {
  readonly group = new THREE.Group();
  private projectiles: Projectile[] = [];
  private readonly shared: SharedGeometry;
  private readonly seg = new THREE.Vector3();
  private readonly dirN = new THREE.Vector3();
  private readonly hitPoint = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.shared = {
      tracer: new THREE.BoxGeometry(0.05, 0.05, 1.1),
      arrowShaft: new THREE.BoxGeometry(0.035, 0.035, 1.0),
      arrowTip: new THREE.BoxGeometry(0.07, 0.07, 0.14),
      fletch: new THREE.BoxGeometry(0.11, 0.11, 0.14),
      trail: new THREE.BoxGeometry(0.05, 0.05, 1.6),
      boltBody: new THREE.BoxGeometry(0.06, 0.06, 0.95),
      boltTip: new THREE.BoxGeometry(0.1, 0.1, 0.16),
      enemyOuter: new THREE.SphereGeometry(ENEMY_SHOT.radius, 8, 6),
      enemyCore: new THREE.SphereGeometry(ENEMY_SHOT.radius * 0.45, 6, 4),
    };
  }

  /** Multiplier applied to every enemy projectile's speed (difficulty). */
  enemySpeedScale = 1;

  spawn(spec: ProjectileSpec): void {
    if (spec.owner === 'enemy') spec = { ...spec, speed: spec.speed * this.enemySpeedScale };
    const p = new Projectile(spec, this.shared);
    this.projectiles.push(p);
    this.group.add(p.mesh);
    if (this.projectiles.length > MAX_PROJECTILES) {
      const old = this.projectiles.shift();
      old?.mesh.removeFromParent();
    }
  }

  spawnEnemyShot(origin: THREE.Vector3, dir: THREE.Vector3, damage: number = ENEMY_SHOT.damage): void {
    this.spawn({
      owner: 'enemy',
      style: 'enemyOrb',
      origin,
      dir,
      speed: ENEMY_SHOT.speed,
      life: ENEMY_SHOT.life,
      damage,
    });
  }

  get count(): number {
    return this.projectiles.length;
  }

  /** Visits every live projectile's position (debug overlay). */
  forEachPosition(fn: (p: THREE.Vector3) => void): void {
    for (const p of this.projectiles) fn(p.pos);
  }

  update(dt: number, host: ProjectileHost): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.update(dt);
      let consumed = p.life <= 0;

      if (!consumed) {
        // Swept test from last position to current position.
        this.seg.subVectors(p.pos, p.prev);
        const len = this.seg.length();
        if (len > 1e-6) {
          this.dirN.copy(this.seg).multiplyScalar(1 / len);
          let bestT = Infinity;
          let bestKind: 'solid' | 'enemy' | 'powerup' | 'player' | null = null;
          let bestEnemy: Enemy3D | null = null;
          let bestPowerUp: PowerUp3D | null = null;

          const solid = raycastSolids(p.prev, this.dirN, len, host.colliders);
          if (solid) {
            bestT = solid.distance;
            bestKind = 'solid';
          }

          if (p.owner === 'player') {
            for (const e of host.enemies) {
              if (!e.alive || p.hit.has(e)) continue;
              const t = rayBox(p.prev, this.dirN, Math.min(len, bestT), e.hitbox);
              if (t !== null && t < bestT) {
                bestT = t;
                bestKind = 'enemy';
                bestEnemy = e;
              }
            }
            for (const pu of host.powerUps) {
              if (!pu.alive || pu.pickup === 'walk') continue;
              const t = rayBox(p.prev, this.dirN, Math.min(len, bestT), pu.hitbox);
              if (t !== null && t < bestT) {
                bestT = t;
                bestKind = 'powerup';
                bestPowerUp = pu;
              }
            }
          } else if (host.playerHitbox) {
            const t = rayBox(p.prev, this.dirN, Math.min(len, bestT), host.playerHitbox);
            if (t !== null && t < bestT) {
              bestT = t;
              bestKind = 'player';
            }
          }

          if (bestKind) {
            consumed = true;
            this.hitPoint.copy(p.prev).addScaledVector(this.dirN, bestT);
            if (bestKind === 'enemy' && bestEnemy && p.pierceLeft > 0 && bestEnemy.vulnerable) {
              // Piercing shot: keep flying after this enemy.
              p.hit.add(bestEnemy);
              p.pierceLeft -= 1;
              consumed = false;
            }
            if (bestKind === 'solid' && solid) {
              this.normal.copy(this.dirN).multiplyScalar(-1);
              host.onSolidImpact(this.hitPoint, this.normal, p.owner);
            } else if (bestKind === 'enemy' && bestEnemy) {
              host.onEnemyImpact(bestEnemy, this.hitPoint, p.damage);
            } else if (bestKind === 'powerup' && bestPowerUp) {
              host.onPowerUpImpact(bestPowerUp, this.hitPoint);
            } else if (bestKind === 'player') {
              host.onPlayerImpact(this.hitPoint, p.damage, p.origin);
            }
          }
        }
      }

      if (consumed) {
        p.mesh.removeFromParent();
        this.projectiles.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const p of this.projectiles) p.mesh.removeFromParent();
    this.projectiles = [];
  }
}
