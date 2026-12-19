/**
 * PowerUp3D.ts — floating metallic winged capsule with a glowing letter emblem
 * ([UP] / [B] / [1UP]) and a spinning light halo. Shoot it to upgrade your weapon.
 */
import * as THREE from 'three';
import { POWERUP } from '../config';
import { boxMesh } from '../engine/meshUtil';
import { material, PALETTE } from '../theme';
import { Entity3D } from './Entity3D';

export type PowerUpKind = 'upgrade' | 'shield' | 'life' | 'health';

const KIND_LOOK: Record<PowerUpKind, { letter: string; color: number; css: string }> = {
  upgrade: { letter: 'UP', color: PALETTE.machineCapsule, css: '#ffd23f' },
  shield: { letter: 'B', color: 0x3ff3ff, css: '#3ff3ff' },
  life: { letter: '1UP', color: 0x6dff6d, css: '#6dff6d' },
  health: { letter: '+', color: 0x2fd45a, css: '#2fd45a' },
};

/** Canvas-drawn emblem so the letter reads crisply in pixel-style. */
function emblemTexture(letter: string, css: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for power-up emblem');
  ctx.fillStyle = '#101418';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = css;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 56, 56);
  ctx.fillStyle = css;
  ctx.font = `bold ${letter.length > 1 ? 26 : 44}px "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`[${letter}]`, 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PowerUp3D extends Entity3D {
  readonly label = 'powerup';
  /** 'shoot' capsules are opened by bullets; 'walk' packs by touching them. */
  pickup: 'shoot' | 'walk' = 'shoot';
  private readonly pod = new THREE.Group();
  private readonly halo: THREE.Mesh;
  private readonly base: THREE.Vector3;
  private readonly phase = Math.random() * Math.PI * 2;
  private time = 0;
  /** Falling drops descend to `restY` (gravity + a small bounce) before they start to bob. */
  private falling = false;
  private fallY = 0;
  private fallVy = 0;
  private restY = 0;

  constructor(readonly kind: PowerUpKind, at: THREE.Vector3) {
    super();
    this.base = at.clone();
    this.group.position.copy(at);
    const look = KIND_LOOK[kind];

    if (kind === 'health') {
      // Medkit: white case with a glowing green cross on both faces. Walk over it to collect.
      this.pickup = 'walk';
      this.pod.add(boxMesh(0.95, 0.75, 0.5, 'healthCase', 0, 0, 0));
      for (const z of [0.27, -0.27]) {
        this.pod.add(boxMesh(0.5, 0.14, 0.06, 'healthCross', 0, 0, z));
        this.pod.add(boxMesh(0.14, 0.5, 0.06, 'healthCross', 0, 0, z));
      }
    } else {
      // Metallic body and wings
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), material('gunmetal'));
      body.scale.set(1.4, 1, 1);
      this.pod.add(body);
      this.pod.add(boxMesh(0.9, 0.06, 0.22, 'gunmetal', -0.7, 0.05, 0));
      this.pod.add(boxMesh(0.9, 0.06, 0.22, 'gunmetal', 0.7, 0.05, 0));

      // Emblem on both faces
      const emblemMat = new THREE.MeshBasicMaterial({ map: emblemTexture(look.letter, look.css), transparent: true });
      emblemMat.userData.unique = true;
      const emblem = new THREE.PlaneGeometry(0.5, 0.5);
      const front = new THREE.Mesh(emblem, emblemMat);
      front.position.z = 0.37;
      const back = new THREE.Mesh(emblem, emblemMat);
      back.position.z = -0.37;
      back.rotation.y = Math.PI;
      this.pod.add(front, back);

    }
    this.group.add(this.pod);

    // Rotating halo
    const haloMat = new THREE.MeshBasicMaterial({
      color: look.color,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    haloMat.userData.unique = true;
    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.9, 16), haloMat);
    this.group.add(this.halo);

    this.updateHitbox();
  }

  /** Advances bobbing, spin, and halo animation. `time` is any monotonically rising clock. */
  update(dt: number): void {
    this.time += dt;
    if (this.falling) {
      this.fallVy -= 14 * dt;
      this.fallY += this.fallVy * dt;
      if (this.fallY <= this.restY) {
        this.fallY = this.restY;
        if (this.fallVy < -3) this.fallVy = -this.fallVy * 0.3;
        else this.falling = false;
      }
      this.base.y = this.fallY;
      this.group.position.y = this.fallY;
      this.pod.rotation.y += dt * POWERUP.podSpin * 3;
      this.halo.rotation.z += dt * POWERUP.haloSpin;
      this.updateHitbox();
      return;
    }
    this.group.position.y = this.base.y + Math.sin(this.time * POWERUP.bobSpeed + this.phase) * POWERUP.bobAmplitude;
    this.pod.rotation.y += dt * POWERUP.podSpin;
    this.halo.rotation.z += dt * POWERUP.haloSpin;
    this.updateHitbox();
  }

  /** Start falling from the current height until the pod rests at `restY`. */
  fallTo(restY: number): void {
    this.restY = restY;
    this.fallY = this.group.position.y;
    this.fallVy = 0;
    this.falling = this.fallY > restY + 0.02;
    if (!this.falling) this.base.y = restY;
  }

  updateHitbox(): void {
    const p = this.group.position;
    const h = POWERUP.halfSize;
    this.hitbox.min.set(p.x - h, p.y - h, p.z - h);
    this.hitbox.max.set(p.x + h, p.y + h, p.z + h);
  }

  /** Called when a player bullet hits the capsule. */
  collect(): void {
    this.alive = false;
  }
}
