/**
 * ParticleSystem3D.ts — blocky low-poly particles, sparks, steam, flash sprites
 * and a fixed pool of point lights for muzzle flashes and explosions.
 */
import * as THREE from 'three';
import { PALETTE, RENDER } from '../theme';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  size: number;
  spin: THREE.Vector3;
  /** Expanding, fading ring (shockwave). */
  ring?: THREE.MeshBasicMaterial;
  /** Smoke puffs grow instead of shrinking. */
  grow?: boolean;
}

interface FlashLight {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  intensity: number;
}

const MAX_PARTICLES = 500;

export class ParticleSystem3D {
  readonly group = new THREE.Group();
  private particles: Particle[] = [];
  private lights: FlashLight[] = [];
  private readonly cube = new THREE.BoxGeometry(1, 1, 1);
  private readonly star: THREE.ShapeGeometry;
  private readonly ringGeo = new THREE.RingGeometry(0.85, 1, 24);
  private readonly materials = new Map<string, THREE.MeshBasicMaterial>();

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.cube.userData.sharedGeometry = true;

    const shape = new THREE.Shape();
    const points = 8;
    for (let i = 0; i < points; i++) {
      const r = i % 2 === 0 ? 0.55 : 0.18;
      const a = (i / points) * Math.PI * 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    this.star = new THREE.ShapeGeometry(shape);
    this.star.userData.sharedGeometry = true;

    for (let i = 0; i < RENDER.maxPointLights; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 8, 2);
      scene.add(light);
      this.lights.push({ light, life: 0, maxLife: 1, intensity: 0 });
    }
  }

  private mat(color: number, additive: boolean, opacity = 1): THREE.MeshBasicMaterial {
    const key = `${color}|${additive}|${opacity}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      this.materials.set(key, m);
    }
    return m;
  }

  private push(p: Particle): void {
    this.particles.push(p);
    this.group.add(p.mesh);
    if (this.particles.length > MAX_PARTICLES) {
      const old = this.particles.shift();
      old?.ring?.dispose();
      old?.mesh.removeFromParent();
    }
  }

  /** Blocky explosion chunks in warm colors. */
  burst(pos: THREE.Vector3, count: number, colors: readonly number[], speed: number, life: number, size: number, gravity = 18): void {
    for (let i = 0; i < count; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      const mesh = new THREE.Mesh(this.cube, this.mat(color, true));
      mesh.position.copy(pos);
      const s = size * (0.6 + Math.random() * 0.8);
      mesh.scale.setScalar(s);
      const dir = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.2 + 0.2, Math.random() * 2 - 1).normalize();
      this.push({
        mesh,
        vel: dir.multiplyScalar(speed * (0.5 + Math.random() * 0.7)),
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life,
        gravity,
        drag: 1.2,
        size: s,
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
      });
    }
  }

  /** Small bright sparks, used when rounds hit metal or armor. */
  sparks(pos: THREE.Vector3, normal: THREE.Vector3 | null = null, count = 6): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.cube, this.mat(PALETTE.spark, true));
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.06);
      const dir = normal
        ? normal.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)).normalize()
        : new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).normalize();
      this.push({
        mesh,
        vel: dir.multiplyScalar(4 + Math.random() * 5),
        life: 0.25 + Math.random() * 0.15,
        maxLife: 0.4,
        gravity: 14,
        drag: 0.5,
        size: 0.06,
        spin: new THREE.Vector3(),
      });
    }
  }

  /** Soft steam puff that drifts upward. */
  steam(pos: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.cube, this.mat(PALETTE.steam, false, 0.35));
    mesh.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2));
    const s = 0.25 + Math.random() * 0.2;
    mesh.scale.setScalar(s);
    this.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4),
      life: 1.2,
      maxLife: 1.2,
      gravity: 0,
      drag: 0.8,
      size: s,
      spin: new THREE.Vector3(),
    });
  }

  /** Expanding glowing blob used for explosions and hit pops. */
  flashBlob(pos: THREE.Vector3, color: number, size: number, life: number): void {
    const mesh = new THREE.Mesh(this.cube, this.mat(color, true, 0.9));
    mesh.position.copy(pos);
    mesh.scale.setScalar(size);
    this.push({ mesh, vel: new THREE.Vector3(), life, maxLife: life, gravity: 0, drag: 0, size, spin: new THREE.Vector3() });
  }

  /** Full explosion: chunks, a hot flash, a light pulse. */
  explosion(pos: THREE.Vector3, scale = 1): void {
    this.burst(pos, Math.round(14 * scale), PALETTE.explosion, 7 * scale, 0.7, 0.35 * scale);
    this.debris(pos, scale);
    this.smoke(pos, scale);
    if (scale >= 0.9) this.shockwave(pos, scale);
    this.flashBlob(pos, 0xffd27a, 1.4 * scale, 0.18);
    this.flashLight(pos, 0xff8a3a, 6 * scale, 0.35);
  }

  /** Dark chunks that tumble out and fall. */
  debris(pos: THREE.Vector3, scale: number): void {
    this.burst(pos, Math.round(6 * scale), [0x2a2a2a, 0x4a4036, 0x6b5a48], 6 * scale, 0.9, 0.22 * scale, 22);
  }

  /** Slow dark puffs that rise and grow. */
  smoke(pos: THREE.Vector3, scale: number): void {
    const n = Math.max(2, Math.round(3 * scale));
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(this.cube, this.mat(0x2e2e2e, false, 0.5));
      mesh.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.4, (Math.random() - 0.5) * 0.8));
      const s = (0.5 + Math.random() * 0.4) * scale;
      mesh.scale.setScalar(s * 0.6);
      this.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8),
        life: 1.3,
        maxLife: 1.3,
        gravity: 0,
        drag: 0.9,
        size: s,
        spin: new THREE.Vector3(1, 1, 0),
        grow: true,
      });
    }
  }

  /** Flat expanding ring on the ground plane. */
  shockwave(pos: THREE.Vector3, scale: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos);
    this.push({ mesh, vel: new THREE.Vector3(), life: 0.4, maxLife: 0.4, gravity: 0, drag: 0, size: 2.2 * scale, spin: new THREE.Vector3(), ring: mat });
  }

  /** Floating ambient speck (firefly / dust / pollen). Pass a world position near the player. */
  mote(pos: THREE.Vector3, color: number, size: number, life: number): void {
    const mesh = new THREE.Mesh(this.cube, this.mat(color, true, 0.9));
    mesh.position.copy(pos);
    mesh.scale.setScalar(size);
    this.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.3) * 0.4, (Math.random() - 0.5) * 0.6),
      life,
      maxLife: life,
      gravity: 0,
      drag: 0.1,
      size,
      spin: new THREE.Vector3(),
    });
  }

  /** Star-shaped muzzle flash plus a brief light. */
  muzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.star, this.mat(PALETTE.muzzleFlash, true));
    mesh.position.copy(pos);
    mesh.scale.setScalar(0.45 + Math.random() * 0.15);
    mesh.lookAt(pos.clone().add(dir));
    mesh.rotateZ(Math.random() * Math.PI * 2);
    this.push({ mesh, vel: new THREE.Vector3(), life: 0.05, maxLife: 0.05, gravity: 0, drag: 0, size: mesh.scale.x, spin: new THREE.Vector3() });
    this.flashLight(pos, 0xffd27a, 2.5, 0.06);
  }

  /** Grab the least-used pooled light and pulse it. */
  flashLight(pos: THREE.Vector3, color: number, intensity: number, life: number): void {
    let best = this.lights[0];
    for (const l of this.lights) if (l.life < best.life) best = l;
    best.light.position.copy(pos);
    best.light.color.setHex(color);
    best.light.intensity = intensity;
    best.life = life;
    best.maxLife = life;
    best.intensity = intensity;
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.ring?.dispose();
        p.mesh.removeFromParent();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      const t = Math.max(0, p.life / p.maxLife);
      if (p.ring) {
        p.mesh.scale.setScalar(Math.max(0.001, p.size * (0.15 + 1.4 * (1 - t))));
        p.ring.opacity = 0.7 * t;
      } else if (p.grow) {
        p.mesh.scale.setScalar(Math.max(0.001, p.size * (0.6 + 1.2 * (1 - t))));
      } else {
        p.mesh.scale.setScalar(Math.max(0.001, p.size * (0.3 + 0.7 * t)));
      }
    }
    for (const l of this.lights) {
      if (l.life > 0) {
        l.life -= dt;
        l.light.intensity = l.intensity * Math.max(0, l.life / l.maxLife);
      } else if (l.light.intensity !== 0) {
        l.light.intensity = 0;
      }
    }
  }

  get particleCount(): number {
    return this.particles.length;
  }

  clear(): void {
    for (const p of this.particles) p.mesh.removeFromParent();
    this.particles = [];
    for (const l of this.lights) {
      l.life = 0;
      l.light.intensity = 0;
    }
  }
}
