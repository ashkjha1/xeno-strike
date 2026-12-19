/**
 * GameWorld.ts — the narrow interface enemies and projectiles use to talk to the game.
 * Keeps entity code independent of Game.ts (no circular imports at runtime).
 */
import type * as THREE from 'three';
import type { DifficultyDef } from '../config';
import type { Enemy3D } from './Enemy3D';
import type { Collider } from '../engine/Collision';
import type { Sfx } from '../audio/Sfx';
import type { ParticleSystem3D } from './ParticleSystem3D';
import type { Player3D } from './Player3D';
import type { ProjectileSystem } from './ProjectileSystem';

export interface GameWorld {
  readonly colliders: readonly Collider[];
  readonly player: Player3D;
  readonly fx: ParticleSystem3D;
  readonly projectiles: ProjectileSystem;
  readonly sfx: Sfx;
  /** Active difficulty multipliers. */
  readonly diff: DifficultyDef;
  /** True when the player can be hurt right now (alive, not rolling, not blinking, not god mode). */
  playerHurtable(): boolean;
  /** An enemy body touched the player. Game decides what that means. */
  onPlayerTouched(sourceLabel: string, damage: number, from?: THREE.Vector3): void;
  /** Z where the stage ends (flyers stay short of it). */
  readonly stageEndZ: number;
  /** Spawn a flying enemy (used by the carrier boss). */
  spawnFlyer(type: 'drone' | 'gunship', at: { x: number; y: number; z: number }): Enemy3D;
  /** Adds camera shake (0..1 trauma). */
  shake(amount: number): void;
}
