/**
 * WeaponModels.ts — low-poly pistol, bow and crossbow meshes for the player's hand.
 * Each build returns the group, muzzle points (local space) and meshes that are only visible
 * while the weapon is loaded (nocked arrow / loaded bolt).
 * The group origin is the right-hand anchor; the weapon points toward -Z.
 */
import * as THREE from 'three';
import type { WeaponLine, WeaponTier } from '../config';
import { boxMesh } from '../engine/meshUtil';

export interface WeaponRig {
  group: THREE.Group;
  /** Local-space muzzle points. Dual pistols alternate between two. */
  muzzles: THREE.Vector3[];
  loaded: THREE.Object3D[];
}

function pistol(g: THREE.Group, x: number, tier: WeaponTier): void {
  const auto = tier === 2;
  g.add(boxMesh(0.07, 0.09, auto ? 0.36 : 0.3, 'gunmetal', x, 0.02, -0.1));
  g.add(boxMesh(0.045, 0.045, auto ? 0.22 : 0.1, 'gunmetal', x, 0.02, auto ? -0.37 : -0.3));
  g.add(boxMesh(0.06, 0.17, 0.08, 'gunStock', x, -0.1, 0.03));
  if (auto) {
    g.add(boxMesh(0.06, 0.24, 0.07, 'gunmetal', x, -0.17, -0.12));
    g.add(boxMesh(0.075, 0.025, 0.2, 'goldTrim', x, 0.075, -0.1));
  }
}

function buildPistol(tier: WeaponTier): WeaponRig {
  const group = new THREE.Group();
  pistol(group, 0, tier);
  const muzzles = [new THREE.Vector3(0, 0.02, tier === 2 ? -0.5 : -0.36)];
  if (tier === 1) {
    // Second pistol in the left hand (the left arm sits 0.6 m to the left of the anchor).
    pistol(group, -0.6, tier);
    muzzles.push(new THREE.Vector3(-0.6, 0.02, -0.36));
  }
  return { group, muzzles, loaded: [] };
}

function arrow(len: number, fire: boolean, x = 0, y = 0): THREE.Group {
  const a = new THREE.Group();
  a.position.set(x, y, 0);
  a.add(boxMesh(0.025, 0.025, len, 'arrowShaft', 0, 0, -len / 2 + 0.1));
  a.add(boxMesh(0.045, 0.045, 0.08, fire ? 'fireGlow' : 'arrowTip', 0, 0, -len + 0.12));
  a.add(boxMesh(0.07, 0.01, 0.12, 'arrowFletch', 0, 0, 0.1));
  a.add(boxMesh(0.01, 0.07, 0.12, 'arrowFletch', 0, 0, 0.1));
  return a;
}

function buildBow(tier: WeaponTier): WeaponRig {
  const group = new THREE.Group();
  const limbKey = tier === 2 ? 'fireGlow' : 'bowWood';
  group.add(boxMesh(0.06, 0.22, 0.07, 'bowLimb', 0, 0, 0));
  for (const sgn of [1, -1]) {
    // Two limb segments that curve back toward the archer (+Z).
    const s1 = boxMesh(0.045, 0.3, 0.05, limbKey, 0, sgn * 0.24, 0.03);
    s1.rotation.x = -sgn * 0.22;
    const s2 = boxMesh(0.04, 0.3, 0.045, limbKey, 0, sgn * 0.5, 0.13);
    s2.rotation.x = -sgn * 0.55;
    group.add(s1, s2);
  }
  group.add(boxMesh(0.012, 1.3, 0.012, 'stringCord', 0, 0, 0.24));
  if (tier === 1) group.add(boxMesh(0.06, 0.05, 0.08, 'goldTrim', 0, 0.12, 0));
  const loaded: THREE.Object3D[] = [];
  const a = arrow(0.7, tier === 2);
  a.position.z = 0.1;
  group.add(a);
  loaded.push(a);
  if (tier >= 1) {
    const b = arrow(0.7, tier === 2, 0, 0.07);
    b.position.z = 0.1;
    group.add(b);
    loaded.push(b);
  }
  return { group, muzzles: [new THREE.Vector3(0, 0, -0.45)], loaded };
}

function buildCrossbow(tier: WeaponTier): WeaponRig {
  const group = new THREE.Group();
  const span = tier === 2 ? 1.15 : tier === 1 ? 0.98 : 0.85;
  group.add(boxMesh(0.07, 0.1, 0.7, 'crossbowStock', 0, 0, 0.0));
  group.add(boxMesh(0.06, 0.16, 0.08, 'crossbowStock', 0, -0.12, 0.18));
  group.add(boxMesh(span, 0.05, 0.06, 'bowLimb', 0, 0.04, -0.3));
  for (const sgn of [1, -1]) {
    const tip = boxMesh(0.2, 0.045, 0.055, 'bowLimb', sgn * (span / 2 + 0.05), 0.04, -0.2);
    tip.rotation.y = sgn * 0.6;
    group.add(tip);
  }
  group.add(boxMesh(span * 0.9, 0.012, 0.012, 'stringCord', 0, 0.04, -0.12));
  group.add(boxMesh(0.09, 0.02, 0.4, 'gunmetal', 0, 0.065, -0.2)); // rail
  if (tier >= 1) {
    group.add(boxMesh(0.09, 0.07, 0.3, 'gunmetal', 0, 0.0, -0.18));
    group.add(boxMesh(0.04, 0.05, 0.16, 'gunmetal', 0, 0.14, -0.05)); // scope
  }
  if (tier === 2) {
    group.add(boxMesh(0.09, 0.025, 0.5, 'goldTrim', 0, -0.05, -0.12));
    for (const sgn of [1, -1]) group.add(boxMesh(0.06, 0.06, 0.06, 'redGlow', sgn * (span / 2 - 0.05), 0.04, -0.3));
  }
  const bolt = new THREE.Group();
  bolt.add(boxMesh(0.03, 0.03, 0.55, 'arrowTip', 0, 0.09, -0.3));
  bolt.add(boxMesh(0.06, 0.06, 0.1, tier === 2 ? 'redGlow' : 'arrowTip', 0, 0.09, -0.6));
  group.add(bolt);
  return { group, muzzles: [new THREE.Vector3(0, 0.09, -0.68)], loaded: [bolt] };
}

export function buildWeapon(line: WeaponLine, tier: WeaponTier): WeaponRig {
  if (line === 'bow') return buildBow(tier);
  if (line === 'crossbow') return buildCrossbow(tier);
  return buildPistol(tier);
}
