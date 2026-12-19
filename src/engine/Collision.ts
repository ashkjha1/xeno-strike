/**
 * Collision.ts — AABB world collision, body movement and ray/segment queries.
 * Bodies are feet-anchored boxes (a cheap stand-in for a capsule).
 */
import * as THREE from 'three';

export interface Collider {
  readonly box: THREE.Box3;
  /** Solid colliders block movement, bullets and line of sight. */
  readonly solid: boolean;
  /** Debug label. */
  readonly name: string;
}

/** Anything that moves through the world with gravity and collision. */
export interface Body {
  readonly position: THREE.Vector3;   // feet centre
  readonly velocity: THREE.Vector3;
  halfWidth: number;
  height: number;
  grounded: boolean;
  /** Set to true for one frame when the body hits a wall while moving sideways. */
  hitWall: boolean;
}

export function createBody(halfWidth: number, height: number): Body {
  return {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    halfWidth,
    height,
    grounded: false,
    hitWall: false,
  };
}

export function bodyBox(position: THREE.Vector3, halfWidth: number, height: number, out: THREE.Box3): THREE.Box3 {
  out.min.set(position.x - halfWidth, position.y, position.z - halfWidth);
  out.max.set(position.x + halfWidth, position.y + height, position.z + halfWidth);
  return out;
}

const scratchBox = new THREE.Box3();

function overlaps(a: THREE.Box3, b: THREE.Box3): boolean {
  return a.min.x < b.max.x && a.max.x > b.min.x
    && a.min.y < b.max.y && a.max.y > b.min.y
    && a.min.z < b.max.z && a.max.z > b.min.z;
}

/** Resolve one axis; returns true if a collision was corrected. */
function resolveAxis(body: Body, axis: 'x' | 'y' | 'z', colliders: readonly Collider[]): boolean {
  let hit = false;
  for (const c of colliders) {
    if (!c.solid) continue;
    bodyBox(body.position, body.halfWidth, body.height, scratchBox);
    if (!overlaps(scratchBox, c.box)) continue;
    const v = body.velocity[axis];
    if (axis === 'y') {
      if (v <= 0) {
        body.position.y = c.box.max.y;
        body.grounded = true;
      } else {
        body.position.y = c.box.min.y - body.height;
      }
      body.velocity.y = 0;
    } else {
      if (Math.abs(v) < 1e-6) continue;
      if (v > 0) body.position[axis] = c.box.min[axis] - body.halfWidth;
      else body.position[axis] = c.box.max[axis] + body.halfWidth;
      body.velocity[axis] = 0;
      hit = true;
    }
  }
  return hit;
}

/**
 * Integrates velocity into position one axis at a time (X, Z, then Y),
 * correcting against solid colliders. Sets `grounded` and `hitWall`.
 * Gravity is NOT applied here; the caller owns gravity and friction.
 */
export function moveBody(body: Body, dt: number, colliders: readonly Collider[]): void {
  body.grounded = false;
  body.hitWall = false;

  body.position.x += body.velocity.x * dt;
  if (resolveAxis(body, 'x', colliders)) body.hitWall = true;

  body.position.z += body.velocity.z * dt;
  if (resolveAxis(body, 'z', colliders)) body.hitWall = true;

  body.position.y += body.velocity.y * dt;
  resolveAxis(body, 'y', colliders);
}

/**
 * Slab-test a ray against a box. `dir` must be normalized.
 * Returns the entry distance (>= 0) or null when there is no hit within maxDist.
 */
export function rayBox(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, box: THREE.Box3): number | null {
  let tmin = 0;
  let tmax = maxDist;
  const axes: Array<'x' | 'y' | 'z'> = ['x', 'y', 'z'];
  for (const a of axes) {
    const o = origin[a];
    const d = dir[a];
    const mn = box.min[a];
    const mx = box.max[a];
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return null;
    } else {
      let t1 = (mn - o) / d;
      let t2 = (mx - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  return tmin;
}

export interface RayHit {
  distance: number;
  collider: Collider;
}

/** Nearest solid collider along a ray. */
export function raycastSolids(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  colliders: readonly Collider[],
): RayHit | null {
  let best: RayHit | null = null;
  for (const c of colliders) {
    if (!c.solid) continue;
    const t = rayBox(origin, dir, maxDist, c.box);
    if (t !== null && (!best || t < best.distance)) best = { distance: t, collider: c };
  }
  return best;
}

/** True when nothing solid lies between two points. */
export function hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3, colliders: readonly Collider[], scratchDir: THREE.Vector3): boolean {
  scratchDir.subVectors(b, a);
  const len = scratchDir.length();
  if (len < 1e-4) return true;
  scratchDir.multiplyScalar(1 / len);
  return raycastSolids(a, scratchDir, len - 0.05, colliders) === null;
}

/** Circle-free AABB overlap test between two boxes. */
export function boxesOverlap(a: THREE.Box3, b: THREE.Box3): boolean {
  return overlaps(a, b);
}
