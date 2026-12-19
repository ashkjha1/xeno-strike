/**
 * LevelBuilder.ts — turns a LevelDef (plain data) into meshes, colliders,
 * trigger volumes and per-frame prop animation.
 */
import * as THREE from 'three';
import type { Collider } from '../engine/Collision';
import { boxMesh } from '../engine/meshUtil';
import type { ParticleSystem3D } from '../entities/ParticleSystem3D';
import { material } from '../theme';
import type { BlockDef, EnemySpawnDef, HazardDef, LevelDef, PropDef, TriggerDef, Vec3 } from './types';

export interface TriggerRuntime {
  def: TriggerDef;
  box: THREE.Box3;
  fired: boolean;
}

export interface HazardRuntime {
  def: HazardDef;
  pos: THREE.Vector3;
  /** Cycle index of the last burst that already hurt the player. */
  hitCycle: number;
  /** 'idle' | 'warn' | 'burst' at the given level time. */
  state(time: number): 'idle' | 'warn' | 'burst';
  cycle(time: number): number;
}

export interface LevelRuntime {
  readonly def: LevelDef;
  readonly root: THREE.Group;
  readonly colliders: Collider[];
  readonly triggers: TriggerRuntime[];
  readonly killBoxes: THREE.Box3[];
  readonly hazards: HazardRuntime[];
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
  // Flowing water: scroll the shared water texture.
  if (def.blocks.some((b) => b.material === 'water')) {
    const tex = material('water').map;
    if (tex) {
      animated.push((dt) => {
        tex.offset.x = (tex.offset.x + dt * 0.04) % 1;
        tex.offset.y = (tex.offset.y + dt * 0.015) % 1;
      });
    }
  }

  const triggers: TriggerRuntime[] = def.triggers.map((t) => {
    const box = new THREE.Box3(v3(t.min), v3(t.max));
    return { def: t, box, fired: false };
  });

  const hazards: HazardRuntime[] = def.hazards.map((h) => {
    const made = buildVent(h, root);
    animated.push(made.animate);
    return made.runtime;
  });

  const killBoxes = def.killVolumes.map((k) => new THREE.Box3(v3(k.min), v3(k.max)));

  return {
    def,
    root,
    colliders,
    triggers,
    killBoxes,
    hazards,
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

function buildVent(h: HazardDef, root: THREE.Group): { runtime: HazardRuntime; animate: (dt: number, time: number, fx: ParticleSystem3D) => void } {
  const pos = v3(h.at);
  const grate = new THREE.Mesh(new THREE.CylinderGeometry(h.radius, h.radius, 0.08, 10), material('gunmetal'));
  grate.position.copy(pos).add(new THREE.Vector3(0, 0.04, 0));
  root.add(grate);
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff5a1a, emissiveIntensity: 0 });
  glowMat.userData.unique = true;
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(h.radius * 0.8, h.radius * 0.8, 0.1, 10), glowMat);
  glow.position.copy(pos).add(new THREE.Vector3(0, 0.06, 0));
  root.add(glow);
  const offset = h.offset ?? 0;
  const phase = (t: number) => (((t + offset) % h.period) + h.period) % h.period;
  const state = (t: number): 'idle' | 'warn' | 'burst' => {
    const p = phase(t);
    if (p >= h.period - h.burst) return 'burst';
    if (p >= h.period - h.burst - h.warn) return 'warn';
    return 'idle';
  };
  const runtime: HazardRuntime = {
    def: h,
    pos,
    hitCycle: -1,
    state,
    cycle: (t) => Math.floor((t + offset) / h.period),
  };
  const top = pos.clone().add(new THREE.Vector3(0, 0.3, 0));
  return {
    runtime,
    animate: (_dt, time, fx) => {
      const st = state(time);
      glowMat.emissiveIntensity = st === 'burst' ? 2 : st === 'warn' ? 0.6 + Math.sin(time * 24) * 0.5 : 0;
      if (st === 'burst') {
        fx.steam(top);
        fx.steam(top);
      }
    },
  };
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
    case 'waterfall': {
      // A cliff with a falling sheet of water, a pool at its foot and drifting mist.
      const g = new THREE.Group();
      g.position.copy(v3(p.at));
      const f = p.face;
      g.add(boxMesh(7, p.height, p.width + 3, 'mossStone', -f * 3.5, p.height / 2, 0));
      g.add(boxMesh(1.6, p.height * 0.6, p.width + 5, 'mossStone', -f * 0.8, p.height * 0.3, 0));
      const tex = streakTexture();
      const sheetMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.height), sheetMat);
      sheet.rotation.y = f * Math.PI / 2;
      sheet.position.set(f * 0.05, p.height / 2, 0);
      sheet.userData.noShadow = true;
      g.add(sheet);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(4, p.width + 1), material('water'));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(f * 2, -0.7, 0);
      g.add(pool);
      const foam = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, p.width),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }),
      );
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(f * 0.9, -0.62, 0);
      g.add(foam);
      const spot = new THREE.Vector3();
      let acc = 0;
      return {
        object: g,
        animate: (dt, time, fx) => {
          tex.offset.y = (tex.offset.y - dt * 0.9) % 1;
          foam.material.opacity = 0.4 + Math.sin(time * 5) * 0.1;
          acc += dt;
          if (acc > 0.12) {
            acc = 0;
            spot.set(g.position.x + f * (0.4 + Math.random() * 1.6), -0.4, g.position.z + (Math.random() - 0.5) * p.width);
            fx.mote(spot, 0xe8f6ff, 0.3 + Math.random() * 0.2, 1.2);
          }
        },
      };
    }
    case 'lamp': {
      const h = p.height ?? 4;
      const g = new THREE.Group();
      g.position.copy(v3(p.at));
      g.add(boxMesh(0.14, h, 0.14, 'gunmetal', 0, h / 2, 0));
      g.add(boxMesh(0.14, 0.14, 0.9, 'gunmetal', 0, h, -0.4));
      g.add(boxMesh(0.5, 0.12, 0.34, 'lampGlow', 0, h - 0.1, -0.8));
      return { object: g };
    }
    case 'grass': {
      const geo = new THREE.ConeGeometry(0.035, 0.42, 3);
      geo.translate(0, 0.21, 0);
      const mesh = new THREE.InstancedMesh(geo, material('grassBlade'), p.count);
      mesh.userData.noShadow = true;
      mesh.frustumCulled = false;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const col = new THREE.Color();
      // Deterministic scatter so the field looks the same on every load.
      let seed = Math.floor(Math.abs(p.at[0] * 31 + p.at[2] * 17)) + 7;
      const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < p.count; i++) {
        const s = 0.6 + rnd() * 0.8;
        e.set((rnd() - 0.5) * 0.35, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.35);
        q.setFromEuler(e);
        m.compose(
          new THREE.Vector3(p.at[0] + (rnd() - 0.5) * p.size[0], p.at[1], p.at[2] + (rnd() - 0.5) * p.size[1]),
          q,
          new THREE.Vector3(s, s * (0.8 + rnd() * 0.8), s),
        );
        mesh.setMatrixAt(i, m);
        col.setHSL(0.26 + rnd() * 0.08, 0.5 + rnd() * 0.2, 0.28 + rnd() * 0.16);
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      return { object: mesh };
    }
    case 'debris': {
      const s = p.scale ?? 1;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 * s, 0), material('debrisStone'));
      m.position.copy(v3(p.at));
      const base = m.position.y;
      const phase = p.at[0] * 0.7 + p.at[2] * 0.3;
      return {
        object: m,
        animate: (_dt, time) => {
          m.position.y = base + Math.sin(time * 0.6 + phase) * 0.6;
          m.rotation.y = time * 0.15 + phase;
          m.rotation.x = Math.sin(time * 0.3 + phase) * 0.3;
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

/** Procedural vertical streaks for the waterfall sheet (no image assets). */
function streakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(150,205,235,0.75)';
  x.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 26; i++) {
    const px = Math.random() * 64;
    const w = 1 + Math.random() * 3;
    const y0 = Math.random() * 128;
    x.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
    x.fillRect(px, y0, w, 30 + Math.random() * 60);
    x.fillRect(px, y0 - 128, w, 30 + Math.random() * 60);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
