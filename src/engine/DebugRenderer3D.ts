/**
 * DebugRenderer3D.ts — immediate-mode wireframe overlay for the 3D Debug Mode.
 * Call begin() → draw calls → end() every frame. Geometry is rebuilt each frame (debug only).
 */
import * as THREE from 'three';

export class DebugRenderer3D {
  readonly group = new THREE.Group();
  private buckets = new Map<number, number[]>();
  private objects = new Map<number, THREE.LineSegments>();
  private materials = new Map<number, THREE.LineBasicMaterial>();

  constructor() {
    this.group.visible = false;
    this.group.renderOrder = 999;
  }

  get visible(): boolean {
    return this.group.visible;
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  begin(): void {
    this.buckets.clear();
  }

  line(a: THREE.Vector3, b: THREE.Vector3, color: number): void {
    let arr = this.buckets.get(color);
    if (!arr) {
      arr = [];
      this.buckets.set(color, arr);
    }
    arr.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }

  box(min: THREE.Vector3, max: THREE.Vector3, color: number): void {
    const c = [
      [min.x, min.y, min.z], [max.x, min.y, min.z], [max.x, min.y, max.z], [min.x, min.y, max.z],
      [min.x, max.y, min.z], [max.x, max.y, min.z], [max.x, max.y, max.z], [min.x, max.y, max.z],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [i, j] of edges) this.line(c[i], c[j], color);
  }

  /** Horizontal ring in the XZ plane. */
  ring(center: THREE.Vector3, radius: number, color: number, segments = 28): void {
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const p = new THREE.Vector3(center.x + Math.cos(a) * radius, center.y, center.z + Math.sin(a) * radius);
      if (prev) this.line(prev, p, color);
      prev = p;
    }
  }

  /** Wire cone from origin along dir, with a half-angle (radians) and length. */
  cone(origin: THREE.Vector3, dir: THREE.Vector3, length: number, halfAngle: number, color: number): void {
    const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(dir, up).normalize();
    const upv = new THREE.Vector3().crossVectors(side, dir).normalize();
    const radius = Math.tan(halfAngle) * length;
    const end = new THREE.Vector3().copy(origin).addScaledVector(dir, length);
    const segs = 16;
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const p = new THREE.Vector3().copy(end)
        .addScaledVector(side, Math.cos(a) * radius)
        .addScaledVector(upv, Math.sin(a) * radius);
      this.line(origin, p, color);
      if (prev) this.line(prev, p, color);
      prev = p;
    }
  }

  end(): void {
    for (const [color, arr] of this.buckets) {
      let obj = this.objects.get(color);
      if (!obj) {
        let mat = this.materials.get(color);
        if (!mat) {
          mat = new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 });
          this.materials.set(color, mat);
        }
        obj = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
        obj.frustumCulled = false;
        obj.renderOrder = 999;
        this.objects.set(color, obj);
        this.group.add(obj);
      }
      obj.geometry.dispose();
      obj.geometry = new THREE.BufferGeometry();
      obj.geometry.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      obj.visible = true;
    }
    for (const [color, obj] of this.objects) {
      if (!this.buckets.has(color)) obj.visible = false;
    }
  }
}
