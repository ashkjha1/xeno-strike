/**
 * Entity3D.ts — base class for everything that lives in the 3D world:
 * owns a THREE.Group, an axis-aligned hitbox, and an alive flag.
 */
import * as THREE from 'three';
import type { Targetable } from '../engine/AimSolver';
import { disposeObject } from '../engine/meshUtil';

export abstract class Entity3D implements Targetable {
  private static sequence = 1;
  readonly id: number = Entity3D.sequence++;
  readonly group = new THREE.Group();
  readonly hitbox = new THREE.Box3();
  alive = true;

  abstract readonly label: string;

  /** Recompute `hitbox` from the entity's current pose. */
  abstract updateHitbox(): void;

  /** Remove from the scene and free any per-instance GPU resources. */
  dispose(): void {
    this.group.removeFromParent();
    disposeObject(this.group);
  }
}
