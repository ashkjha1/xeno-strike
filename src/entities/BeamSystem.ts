/**
 * BeamSystem.ts — short-lived volumetric laser trails: a bright white core wrapped in
 * a cyan glow. Purely visual; the damage is resolved by Game in one instant hitscan.
 */
import * as THREE from 'three';
import { material } from '../theme';

interface Beam {
  root: THREE.Group;
  life: number;
  maxLife: number;
}

const BEAM_LIFE = 0.12;

export class BeamSystem {
  readonly group = new THREE.Group();
  private beams: Beam[] = [];
  private readonly coreGeo: THREE.CylinderGeometry;
  private readonly glowGeo: THREE.CylinderGeometry;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    // Unit-length cylinders along +Z so lookAt + scale.z gives any length.
    this.coreGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6);
    this.coreGeo.rotateX(Math.PI / 2);
    this.glowGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 6);
    this.glowGeo.rotateX(Math.PI / 2);
    this.coreGeo.userData.sharedGeometry = true;
    this.glowGeo.userData.sharedGeometry = true;
  }

  /** Draw a beam from `from` to `to` for a fraction of a second. */
  fire(from: THREE.Vector3, to: THREE.Vector3): void {
    const len = from.distanceTo(to);
    if (len < 0.01) return;
    const root = new THREE.Group();
    root.position.copy(from).lerp(to, 0.5);
    root.lookAt(to);
    root.scale.set(1, 1, len);
    root.add(new THREE.Mesh(this.glowGeo, material('laserGlow')));
    root.add(new THREE.Mesh(this.coreGeo, material('laserCore')));
    this.group.add(root);
    this.beams.push({ root, life: BEAM_LIFE, maxLife: BEAM_LIFE });
    if (this.beams.length > 40) {
      const old = this.beams.shift();
      old?.root.removeFromParent();
    }
  }

  update(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        b.root.removeFromParent();
        this.beams.splice(i, 1);
        continue;
      }
      // Trail thins as it fades, keeping the length the beam was fired with.
      const k = Math.max(0.2, b.life / b.maxLife);
      b.root.children.forEach((c) => c.scale.set(k, k, 1));
    }
  }

  clear(): void {
    for (const b of this.beams) b.root.removeFromParent();
    this.beams = [];
  }
}
