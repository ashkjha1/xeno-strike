/**
 * AimSolver.ts — crosshair raycast plus soft aim assist.
 *
 * 1. Trace from the camera through the crosshair to find the world point it covers.
 * 2. If a live target sits inside a narrow screen-space cone, and has line of sight,
 *    pull the aim point toward that target's centre (magnetism). Tunables: AIM_ASSIST.
 */
import * as THREE from 'three';
import { Settings } from './Settings';
import { AIM_ASSIST } from '../config';
import { Collider, hasLineOfSight, raycastSolids, rayBox } from './Collision';

/** Anything the crosshair can lock onto. */
export interface Targetable {
  readonly id: number;
  readonly hitbox: THREE.Box3;
  readonly alive: boolean;
  readonly label: string;
}

export interface AimResult {
  /** World point the crosshair (after assist) resolves to. */
  point: THREE.Vector3;
  /** Pure crosshair hit point, before assist. */
  rawPoint: THREE.Vector3;
  /** Locked target when the assist is engaged, else null. */
  locked: Targetable | null;
  /** Whether the raw ray already sits inside the locked target. */
  rawOnTarget: boolean;
}

/** Player-selected aim-assist level -> multipliers for the cone and the magnet pull. */
export function aimAssistScale(): { cone: number; magnet: number } {
  switch (Settings.aimAssist) {
    case 'off': return { cone: 0, magnet: 0 };
    case 'low': return { cone: 0.6, magnet: 0.5 };
    case 'high': return { cone: 1.5, magnet: 1.3 };
    default: return { cone: 1, magnet: 1 };
  }
}

export class AimSolver {
  readonly result: AimResult = {
    point: new THREE.Vector3(),
    rawPoint: new THREE.Vector3(),
    locked: null,
    rawOnTarget: false,
  };

  private readonly dir = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly toTarget = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();

  solve(camera: THREE.Camera, colliders: readonly Collider[], targets: readonly Targetable[]): AimResult {
    const { result } = this;
    camera.getWorldPosition(this.origin);
    camera.getWorldDirection(this.dir);

    // 1) Raw crosshair trace: nearest of solid geometry or a live target.
    let distance: number = AIM_ASSIST.traceRange;
    let rawTargetId: number | null = null;
    const wall = raycastSolids(this.origin, this.dir, AIM_ASSIST.traceRange, colliders);
    if (wall) distance = wall.distance;
    for (const t of targets) {
      if (!t.alive) continue;
      const hitT = rayBox(this.origin, this.dir, distance, t.hitbox);
      if (hitT !== null) {
        distance = hitT;
        rawTargetId = t.id;
      }
    }
    result.rawPoint.copy(this.origin).addScaledVector(this.dir, distance);
    result.point.copy(result.rawPoint);
    result.rawOnTarget = rawTargetId !== null;
    result.locked = null;

    // 2) Soft aim assist.
    const assist = aimAssistScale();
    if (!AIM_ASSIST.enabled || assist.cone === 0) return result;

    const coneCos = Math.cos(THREE.MathUtils.degToRad(AIM_ASSIST.coneAngleDeg * assist.cone));
    let best: Targetable | null = null;
    let bestCos = -2;
    let bestCenter: THREE.Vector3 | null = null;

    for (const t of targets) {
      if (!t.alive) continue;
      t.hitbox.getCenter(this.center);
      this.toTarget.subVectors(this.center, this.origin);
      const dist = this.toTarget.length();
      if (dist < 0.5 || dist > AIM_ASSIST.maxRange) continue;
      this.toTarget.multiplyScalar(1 / dist);
      const cosAngle = this.toTarget.dot(this.dir);
      if (cosAngle < coneCos || cosAngle <= bestCos) continue;
      if (AIM_ASSIST.requireLineOfSight && !hasLineOfSight(this.origin, this.center, colliders, this.scratch)) continue;
      best = t;
      bestCos = cosAngle;
      bestCenter = this.center.clone();
    }

    if (best && bestCenter) {
      result.locked = best;
      // Already pointing at this target: no pull needed, the ray is on it.
      if (rawTargetId !== best.id) {
        result.point.lerp(bestCenter, Math.min(1, AIM_ASSIST.magnetStrength * assist.magnet));
      }
    }
    return result;
  }
}
