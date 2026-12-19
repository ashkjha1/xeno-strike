/**
 * Enemy3D.ts — base class for all hostile units. Handles hit points, the white
 * hit-flash, and the common damage result contract used by the game loop.
 */
import * as THREE from 'three';
import { Entity3D } from './Entity3D';
import type { GameWorld } from './GameWorld';

/** killed: remove and score. hurt: keep going. blocked: armor absorbed the hit. */
export type DamageResult = 'killed' | 'hurt' | 'blocked';

export abstract class Enemy3D extends Entity3D {
  abstract readonly score: number;
  protected hp = 1;
  /** Full health, captured on first damage (for the floating bar). */
  maxHp = 0;
  /** Game clock of the last player hit. */
  lastHitAt = -99;
  /** Optional capsule dropped on death. */
  /** Boss flag: bigger explosion, health bar, ends the stage when killed. */
  isBoss = false;
  dropKind: 'shield' | 'life' | 'health' | null = null;
  /** Per-instance materials that flash white when hit. */
  protected flashMaterials: THREE.MeshStandardMaterial[] = [];
  private flashTimer = 0;

  /** Advance one fixed step. */
  abstract update(dt: number, world: GameWorld): void;

  /** Apply damage at a world point. */
  abstract takeDamage(amount: number, point: THREE.Vector3): DamageResult;

  /** Whether this enemy currently accepts damage (turret armor is closed = false). */
  get vulnerable(): boolean {
    return true;
  }

  get hitPoints(): number {
    return this.hp;
  }

  flash(duration = 0.09): void {
    this.flashTimer = duration;
    for (const m of this.flashMaterials) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = 1.2;
    }
  }

  protected tickFlash(dt: number): void {
    if (this.flashTimer <= 0) return;
    this.flashTimer -= dt;
    if (this.flashTimer <= 0) {
      for (const m of this.flashMaterials) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  }
}
