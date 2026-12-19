/**
 * meshUtil.ts — small helpers for building low-poly meshes.
 */
import * as THREE from 'three';
import { createMaterial, material, MaterialKey } from '../theme';

/** Box mesh using a shared (cached) material. */
export function boxMesh(w: number, h: number, d: number, key: MaterialKey, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(key));
  mesh.position.set(x, y, z);
  return mesh;
}

/** Box mesh with its own material copy. Safe to mutate (hit flash, fades). */
export function uniqueBoxMesh(w: number, h: number, d: number, key: MaterialKey, x = 0, y = 0, z = 0): THREE.Mesh {
  const mat = createMaterial(key);
  mat.userData.unique = true;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Returns a per-instance material for the given recipe (mutable). */
export function uniqueMaterial(key: MaterialKey): THREE.MeshStandardMaterial {
  const mat = createMaterial(key);
  mat.userData.unique = true;
  return mat;
}

/** Frees geometry, and per-instance materials (shared ones are left alone). */
export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && !mesh.userData.sharedGeometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) if (m.userData.unique) m.dispose();
    }
  });
}
