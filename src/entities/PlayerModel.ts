/**
 * PlayerModel.ts — the articulated low-poly 80s action hero: red headband with a
 * physics ribbon, blue/olive vest, chunky rifle that changes with each weapon.
 * Pure visuals: Player3D decides what the body is doing; this class animates it.
 */
import * as THREE from 'three';
import type { WeaponId } from '../config';
import { boxMesh } from '../engine/meshUtil';

const WAIST_Y = 0.95;
const RIBBON_SEGMENTS = 3;

export class PlayerModel {
  /** Child of the entity group. Scale.y is used for crouching. */
  readonly root = new THREE.Group();
  /** Rotates for somersaults and rolls. Pivot sits at the waist. */
  readonly flip = new THREE.Group();
  /** Muzzle is the barrel tip, used as the bullet spawn point. */
  readonly muzzle = new THREE.Object3D();

  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly rifle = new THREE.Group();
  private readonly rifleParts: Record<'barrel' | 'cannon' | 'tip' | 'scope' | 'receiver' | 'vent' | 'emitter' | 'heatRing', THREE.Object3D>;
  private readonly ribbon: THREE.Group[] = [];
  private readonly ribbonAngle: number[] = [];
  private readonly ribbonVel: number[] = [];

  private walkPhase = 0;
  private time = 0;
  private crouch = 0;

  constructor() {
    this.root.add(this.flip);
    this.flip.position.set(0, WAIST_Y, 0);

    // Torso: blue vest over olive shirt
    this.flip.add(boxMesh(0.5, 0.62, 0.3, 'playerVest', 0, 0.31, 0));
    this.flip.add(boxMesh(0.36, 0.12, 0.32, 'playerVestOlive', 0, 0.02, 0));
    this.flip.add(boxMesh(0.12, 0.12, 0.08, 'gunmetal', 0, 0.2, -0.17)); // chest buckle

    // Head + red headband
    const head = new THREE.Group();
    head.position.set(0, 0.8, 0);
    this.flip.add(head);
    head.add(boxMesh(0.3, 0.3, 0.3, 'playerSkin', 0, 0, 0));
    head.add(boxMesh(0.32, 0.06, 0.32, 'playerHeadband', 0, 0.1, 0));
    head.add(boxMesh(0.28, 0.04, 0.02, 'playerSkin', 0, -0.04, -0.15)); // visor shadow strip

    // Ribbon: chain of pivots that trail from the back of the headband
    let parent: THREE.Object3D = head;
    let anchorZ = 0.14;
    for (let i = 0; i < RIBBON_SEGMENTS; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.08 : 0, i === 0 ? 0.13 : anchorZ);
      parent.add(seg);
      seg.add(boxMesh(0.08, 0.14, 0.14, 'playerHeadband', 0, 0, 0.07));
      this.ribbon.push(seg);
      this.ribbonAngle.push(0.9);
      this.ribbonVel.push(0);
      parent = seg;
      anchorZ = 0.14;
    }

    // Legs: hip-pivoted, thigh+shin as one block, boots at the bottom
    for (const [leg, x] of [[this.legL, -0.14], [this.legR, 0.14]] as const) {
      leg.position.set(x, -0.02, 0);
      leg.add(boxMesh(0.19, 0.84, 0.2, 'playerPants', 0, -0.44, 0));
      leg.add(boxMesh(0.2, 0.1, 0.28, 'playerBoots', 0, -0.9, -0.03));
      this.flip.add(leg);
    }

    // Arms: shoulder-pivoted, pointing forward when aiming
    for (const [arm, x] of [[this.armL, -0.36], [this.armR, 0.36]] as const) {
      arm.position.set(x, 0.5, 0);
      arm.rotation.x = Math.PI / 2;
      arm.add(boxMesh(0.15, 0.44, 0.15, 'playerVest', 0, -0.22, 0));
      arm.add(boxMesh(0.13, 0.1, 0.13, 'playerSkin', 0, -0.44, 0));
      this.flip.add(arm);
    }

    // Rifle: parts for rifle and spread variants, switched by setWeapon()
    this.rifle.position.set(0.24, 0.5, -0.5);
    this.flip.add(this.rifle);
    const receiver = boxMesh(0.1, 0.13, 0.46, 'gunmetal', 0, 0, -0.08);
    const barrel = boxMesh(0.05, 0.05, 0.5, 'gunmetal', 0, 0.02, -0.55);
    const cannon = boxMesh(0.16, 0.16, 0.42, 'spreadCannon', 0, 0.02, -0.5);
    const tip = boxMesh(0.2, 0.2, 0.04, 'spreadCannon', 0, 0.02, -0.74);
    const scope = boxMesh(0.05, 0.05, 0.16, 'gunmetal', 0, 0.1, -0.1);
    const stock = boxMesh(0.08, 0.12, 0.3, 'gunStock', 0, -0.01, 0.2);
    const mag = boxMesh(0.06, 0.18, 0.08, 'gunmetal', 0, -0.15, -0.12);
    // Machine gun: heat-vent block on top of the receiver. Laser: glowing emitter at the barrel tip.
    const vent = boxMesh(0.12, 0.07, 0.3, 'machineVent', 0, 0.1, -0.25);
    const emitter = boxMesh(0.09, 0.09, 0.12, 'laserEmitter', 0, 0.02, -0.82);
    const heatRing = boxMesh(0.12, 0.12, 0.06, 'gunmetal', 0, 0.02, -0.62);
    this.rifleParts = { receiver, barrel, cannon, tip, scope, vent, emitter, heatRing };
    this.rifle.add(vent, emitter, heatRing);
    this.rifle.add(receiver, barrel, cannon, tip, scope, stock, mag);
    this.rifle.add(this.muzzle);
    this.setWeapon('rifle');

    this.flip.add(this.armL, this.armR);
  }

  setWeapon(id: WeaponId): void {
    const p = this.rifleParts;
    const isSpread = id === 'spread';
    const isMachine = id === 'machine';
    const isLaser = id === 'laser';
    p.barrel.visible = !isSpread;
    p.cannon.visible = isSpread;
    p.tip.visible = isSpread;
    p.scope.visible = id === 'rifle' || isLaser;
    p.vent.visible = isMachine;
    p.heatRing.visible = isMachine;
    p.emitter.visible = isLaser;
    p.receiver.visible = true;
    this.muzzle.position.set(0, 0.02, isSpread || isLaser ? -0.82 : -0.8);
  }

  /** Yaw of the model in radians (player faces where the camera looks). */
  setYaw(yaw: number): void {
    this.root.rotation.y = yaw;
  }

  /** Somersault or roll rotation about the waist, in radians. */
  setFlip(angle: number): void {
    this.flip.rotation.x = angle;
  }

  /** Move the waist height up for crouching (0 = standing, 1 = crouched). */
  setCrouch(amount: number): void {
    this.crouch = THREE.MathUtils.clamp(amount, 0, 1);
    this.root.scale.y = 1 - 0.44 * this.crouch;
  }

  /** Muzzle position in world space. */
  muzzleWorld(out: THREE.Vector3): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.muzzle.getWorldPosition(out);
  }

  /** Per-frame animation. `speed` is horizontal m/s, `vy` vertical m/s. */
  update(dt: number, speed: number, grounded: boolean, vy: number, sprintFactor: number): void {
    this.time += dt;
    const moving = grounded ? Math.min(1, speed / 7.5) : 0;
    this.walkPhase += dt * (3 + speed * 0.9) * (grounded ? 1 : 0);
    const swing = Math.sin(this.walkPhase) * 0.9 * moving;

    if (grounded) {
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
    } else {
      // Tuck legs while airborne
      this.legL.rotation.x += (-0.7 - this.legL.rotation.x) * Math.min(1, dt * 12);
      this.legR.rotation.x += (-0.7 - this.legR.rotation.x) * Math.min(1, dt * 12);
    }

    // Gentle arm bob while aiming forward
    const bob = Math.sin(this.time * 4) * 0.03 + moving * Math.sin(this.walkPhase * 2) * 0.04;
    this.armL.rotation.x = Math.PI / 2 + bob;
    this.armR.rotation.x = Math.PI / 2 - bob * 0.5;

    // Ribbon: spring-damped chain; it streams backwards at speed and dangles at rest.
    const trail = THREE.MathUtils.clamp(sprintFactor, 0, 1);
    for (let i = 0; i < this.ribbon.length; i++) {
      const target = 0.9 - trail * 0.9 + Math.sin(this.time * 7 + i * 0.8) * 0.12 - THREE.MathUtils.clamp(vy * 0.02, -0.3, 0.3);
      const acc = (target - this.ribbonAngle[i]) * 70 - this.ribbonVel[i] * 10;
      this.ribbonVel[i] += acc * dt;
      this.ribbonAngle[i] += this.ribbonVel[i] * dt;
      this.ribbon[i].rotation.x = this.ribbonAngle[i];
    }
  }

  /** For invulnerability blink. */
  setVisible(v: boolean): void {
    this.root.visible = v;
  }
}
