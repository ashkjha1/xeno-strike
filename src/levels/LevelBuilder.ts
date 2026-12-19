/**
 * LevelBuilder.ts — turns a LevelDef (plain data) into meshes, colliders,
 * trigger volumes and per-frame prop animation.
 */
import * as THREE from 'three';
import type { Collider } from '../engine/Collision';
import { boxMesh } from '../engine/meshUtil';
import type { ParticleSystem3D } from '../entities/ParticleSystem3D';
import { material } from '../theme';
import type { BlockDef, EnemySpawnDef, LevelDef, PropDef, TriggerDef, Vec3 } from './types';

export interface TriggerRuntime {
  def: TriggerDef;
  box: THREE.Box3;
  fired: boolean;
}

export interface LevelRuntime {
  readonly def: LevelDef;
  readonly root: THREE.Group;
  readonly colliders: Collider[];
  readonly triggers: TriggerRuntime[];
  readonly killBoxes: THREE.Box3[];
  readonly staticEnemies: EnemySpawnDef[];
  /** Per-frame prop animation (beacons, steam, cores). */
  animate(dt: number, time: number, fx: ParticleSystem3D): void;
  dispose(): void;
}

const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);

export function buildLevel(def: LevelDef, scene: THREE.Scene): LevelRuntime {
  const root = new THREE.Group();
  root.name = `level:${def.id}`;
  scene.add(root);

  const colliders: Collider[] = [];
  const animated: Array<(dt: number, time: number, fx: ParticleSystem3D) => void> = [];

  // --- Blocks: collision + visual ---
  for (const b of def.blocks) addBlock(b, root, colliders);

  // --- Props ---
  for (const p of def.props) {
    const made = buildProp(p);
    root.add(made.object);
    if (made.animate) animated.push(made.animate);
  }

  // --- Triggers ---
  const triggers: TriggerRuntime[] = def.triggers.map((t) => {
    const box = new THREE.Box3(v3(t.min), v3(t.max));
    return { def: t, box, fired: false };
  });

  const killBoxes = def.killVolumes.map((k) => new THREE.Box3(v3(k.min), v3(k.max)));

  return {
    def,
    root,
    colliders,
    triggers,
    killBoxes,
    staticEnemies: def.staticEnemies,
    animate(dt, time, fx) {
      for (const fn of animated) fn(dt, time, fx);
    },
    dispose() {
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry && !mesh.userData.sharedGeometry) mesh.geometry.dispose();
      });
      root.removeFromParent();
    },
  };
}

function addBlock(b: BlockDef, root: THREE.Group, colliders: Collider[]): void {
  const min = v3(b.min);
  const max = v3(b.max);
  const box = new THREE.Box3(min, max);
  const solid = b.solid ?? true;
  const visible = b.visible ?? true;
  colliders.push({ box, solid, name: b.name ?? b.material });

  if (!visible) return;
  const size = new THREE.Vector3().subVectors(max, min);
  const center = new THREE.Vector3().addVectors(min, max).multiplyScalar(0.5);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), material(b.material));
  mesh.position.copy(center);
  mesh.userData.sharedGeometry = false;
  root.add(mesh);
}

type Animator = (dt: number, time: number, fx: ParticleSystem3D) => void;

function buildProp(p: PropDef): { object: THREE.Object3D; animate?: Animator } {
  switch (p.type) {
    case 'palm': {
      const s = p.scale ?? 1;
      const g = new THREE.Group();
      g.position.copy(v3(p.at));
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 4.6 * s, 5), material('bark'));
      trunk.position.y = 2.3 * s;
      trunk.rotation.z = 0.12;
      g.add(trunk);
      for (let i = 0; i < 7; i++) {
        const frond = new THREE.Group();
        frond.position.set(0, 4.6 * s, 0);
        frond.rotation.y = (i / 7) * Math.PI * 2;
        const leaf = boxMesh(0.16 * s, 0.05 * s, 2.6 * s, 'leaf', 0, -0.2 * s, -1.2 * s);
        leaf.rotation.x = 0.45;
        frond.add(leaf);
        g.add(frond);
      }
      return { object: g };
    }
    case 'bush': {
      const s = p.scale ?? 1;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 * s, 0), material('camo'));
      m.position.copy(v3(p.at)).add(new THREE.Vector3(0, 0.6 * s, 0));
      m.scale.set(1.2, 0.8, 1.2);
      return { object: m };
    }
    case 'rock': {
      const s = p.scale ?? 1;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 * s, 0), material('mossStone'));
      m.position.copy(v3(p.at)).add(new THREE.Vector3(0, 0.5 * s, 0));
      m.rotation.set(0.3, 0.8, 0.2);
      return { object: m };
    }
    case 'crate': {
      const s = p.size ?? 1;
      const m = boxMesh(s, s, s, 'woodPlank', p.at[0], p.at[1] + s / 2, p.at[2]);
      return { object: m };
    }
    case 'steamPipe': {
      const g = new THREE.Group();
      g.position.copy(v3(p.at));
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, p.height, 6), material('rustSteel'));
      pipe.position.y = p.height / 2;
      g.add(pipe);
      g.add(boxMesh(0.5, 0.12, 0.5, 'gunmetal', 0, 0.3, 0));
      const top = v3([p.at[0], p.at[1] + p.height, p.at[2]]);
      return {
        object: g,
        animate: (_dt, time, fx) => {
          // Puff steam roughly every 0.35 s, staggered per pipe.
          const phase = (time + p.at[2] * 0.13) % 0.35;
          if (phase < 0.016) fx.steam(top);
        },
      };
    }
    case 'beacon': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), material('beacon'));
      m.position.copy(v3(p.at));
      const mat = m.material as THREE.MeshStandardMaterial;
      const own = mat.clone();
      m.material = own;
      return {
        object: m,
        animate: (_dt, time) => {
          // Blink: the emissive pulses on and off.
          own.emissiveIntensity = Math.sin(time * 7) > 0 ? 1.2 : 0.05;
        },
      };
    }
    case 'bridgePost': {
      return { object: boxMesh(0.3, 1.3, 0.3, 'woodPlank', p.at[0], p.at[1] + 0.65, p.at[2]) };
    }
    case 'alienCore': {
      const s = p.scale ?? 1;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 * s, 1), material('alienFlesh'));
      m.position.copy(v3(p.at));
      return {
        object: m,
        animate: (_dt, time) => {
          // Slow breathing scale, the boss-wall "heart".
          const k = 1 + Math.sin(time * 1.8) * 0.05;
          m.scale.setScalar(k);
        },
      };
    }
    case 'canopy': {
      const s = p.scale ?? 1;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(6 * s, 1), material('camo'));
      m.position.copy(v3(p.at));
      m.scale.set(1, 0.55, 1);
      return { object: m };
    }
  }
}
