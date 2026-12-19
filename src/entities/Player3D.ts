/**
 * Player3D.ts — the player: Contra-style movement (snappy run, variable jump with
 * somersault, dodge roll with i-frames, crouch), weapon state and respawn.
 */
import * as THREE from 'three';
import { CONTROLS, MOUSE, PLAYER, WEAPONS, type WeaponLine, type WeaponStats, type WeaponTier } from '../config';
import { Collider, bodyBox, Body, createBody, moveBody } from '../engine/Collision';
import type { CameraRig } from '../engine/CameraRig';
import type { Input } from '../engine/Input';
import { Entity3D } from './Entity3D';
import type { GameWorld } from './GameWorld';
import { PlayerModel } from './PlayerModel';

const TWO_PI = Math.PI * 2;

export class Player3D extends Entity3D {
  readonly label = 'player';
  readonly model = new PlayerModel();
  readonly body: Body = createBody(PLAYER.halfWidth, PLAYER.standHeight);
  weaponLine: WeaponLine = PLAYER.defaultWeapon;
  weaponTier: WeaponTier = 0;

  private fireCooldown = 0;
  private rollTimer = 0;
  private rollCooldownTimer = 0;
  private iFrameTimer = 0;
  private invulnTimer = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  /** A shield pickup absorbs the next hit. */
  shield = false;
  health: number = PLAYER.maxHealth;
  private blinkTime = 0;
  private crouched = false;
  private height: number = PLAYER.standHeight;
  private readonly rollDir = new THREE.Vector3();
  private readonly moveDir = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly tmpCenter = new THREE.Vector3();

  constructor() {
    super();
    this.group.add(this.model.root);
    this.model.setWeapon(this.weaponLine, this.weaponTier);
    this.updateHitbox();
  }

  get stats(): WeaponStats {
    return WEAPONS[this.weaponLine][this.weaponTier];
  }

  get isRolling(): boolean {
    return this.rollTimer > 0;
  }

  get isCrouched(): boolean {
    return this.crouched;
  }

  get isGrounded(): boolean {
    return this.body.grounded;
  }

  /** i-frames, roll, or post-respawn blink: the player cannot take damage right now. */
  get invulnerable(): boolean {
    return this.iFrameTimer > 0 || this.rollTimer > 0 || this.invulnTimer > 0;
  }

  /** 0..1 roll readiness for the HUD. */
  get rollCharge(): number {
    return this.rollTimer > 0 ? 0 : 1 - Math.max(0, Math.min(1, this.rollCooldownTimer / PLAYER.rollCooldown));
  }

  heal(amount: number): number {
    const before = this.health;
    this.health = Math.min(PLAYER.maxHealth, this.health + amount);
    return this.health - before;
  }

  grantInvulnerability(seconds: number): void {
    this.invulnTimer = Math.max(this.invulnTimer, seconds);
  }

  get horizontalSpeed(): number {
    return Math.hypot(this.body.velocity.x, this.body.velocity.z);
  }

  get remainingInvulnerability(): number {
    return Math.max(this.invulnTimer, this.iFrameTimer);
  }

  /** Centre of the body, used for aim and debug. */
  centre(out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.body.position.x, this.body.position.y + this.height * 0.5, this.body.position.z);
  }

  setWeapon(line: WeaponLine, tier: WeaponTier): void {
    this.weaponLine = line;
    this.weaponTier = tier;
    this.model.setWeapon(line, tier);
  }

  /** One tier up. Returns false when already at the top tier. */
  upgradeWeapon(): boolean {
    if (this.weaponTier >= 2) return false;
    this.setWeapon(this.weaponLine, (this.weaponTier + 1) as WeaponTier);
    return true;
  }

  /** Losing a life costs one tier (never below the base weapon). */
  downgradeWeapon(): void {
    if (this.weaponTier > 0) this.setWeapon(this.weaponLine, (this.weaponTier - 1) as WeaponTier);
  }

  canFire(): boolean {
    return this.alive && this.fireCooldown <= 0;
  }

  /** Call once per trigger pull. Starts the weapon's cooldown. */
  startCooldown(): void {
    this.fireCooldown = this.stats.cooldown;
    this.model.cycleMuzzle();
  }

  /** Spawn position and facing for the weapon. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    return this.model.muzzleWorld(out);
  }

  /** Place the player at a spot with a fresh state, blinking for `invulnSeconds`. */
  respawnAt(pos: THREE.Vector3, invulnSeconds: number): void {
    this.body.position.copy(pos);
    this.body.velocity.set(0, 0, 0);
    this.body.grounded = false;
    this.crouched = false;
    this.height = PLAYER.standHeight;
    this.rollTimer = 0;
    this.rollCooldownTimer = 0;
    this.iFrameTimer = 0;
    this.fireCooldown = 0;
    this.invulnTimer = invulnSeconds;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.shield = false;
    this.health = PLAYER.maxHealth;
    this.alive = true;
    this.setWeapon(this.weaponLine, this.weaponTier);
    this.group.position.copy(pos);
    this.updateHitbox();
  }

  kill(): void {
    this.alive = false;
  }

  updateHitbox(): void {
    bodyBox(this.body.position, this.body.halfWidth, this.height, this.hitbox);
  }

  /**
   * Fixed-step update: reads input, moves through the world, animates the model.
   * Intended order each step: Player.update → camera → enemies → projectiles.
   */
  update(dt: number, input: Input, rig: CameraRig, colliders: readonly Collider[], world: GameWorld): void {
    this.fireCooldown -= dt;
    this.rollCooldownTimer -= dt;
    this.iFrameTimer -= dt;
    this.invulnTimer -= dt;
    this.rollTimer -= dt;
    this.blinkTime += dt;

    if (!this.alive) return;

    const v = this.body.velocity;

    // --- Desired direction, relative to the camera's flat yaw ---
    rig.forwardFlat(this.fwd);
    rig.rightFlat(this.right);
    this.moveDir.set(0, 0, 0);
    if (input.isDown(CONTROLS.forward)) this.moveDir.add(this.fwd);
    if (input.isDown(CONTROLS.back)) this.moveDir.sub(this.fwd);
    if (input.isDown(CONTROLS.right)) this.moveDir.add(this.right);
    if (input.isDown(CONTROLS.left)) this.moveDir.sub(this.right);
    this.moveDir.addScaledVector(this.fwd, input.touchMove.y);
    this.moveDir.addScaledVector(this.right, input.touchMove.x);
    if (this.moveDir.lengthSq() > 1e-6) this.moveDir.normalize();

    // --- Crouch (hold) ---
    this.crouched = input.isDown(CONTROLS.crouch) && this.body.grounded && this.rollTimer <= 0;
    this.height = this.crouched ? PLAYER.crouchHeight : PLAYER.standHeight;

    // --- Dodge roll (Shift / right click) ---
    const wantsRoll = input.wasPressed(CONTROLS.roll) || input.mouseWasPressed(MOUSE.roll);
    if (wantsRoll && this.rollTimer <= 0 && this.rollCooldownTimer <= 0) {
      if (this.moveDir.lengthSq() > 0) this.rollDir.copy(this.moveDir);
      else this.rollDir.copy(this.fwd);
      this.rollTimer = PLAYER.rollDuration;
      this.iFrameTimer = PLAYER.rollIFrames;
      this.rollCooldownTimer = PLAYER.rollCooldown;
      world.sfx.play('roll');
    }

    // --- Horizontal velocity ---
    const speed = PLAYER.walkSpeed * (this.crouched ? PLAYER.crouchSpeedMultiplier : 1);
    if (this.rollTimer > 0) {
      v.x = this.rollDir.x * PLAYER.rollSpeed;
      v.z = this.rollDir.z * PLAYER.rollSpeed;
    } else {
      const accel = this.body.grounded ? PLAYER.groundAccel : PLAYER.airAccel;
      v.x = approach(v.x, this.moveDir.x * speed, accel * dt);
      v.z = approach(v.z, this.moveDir.z * speed, accel * dt);
    }

    // --- Jump (variable height, no flip) ---
    this.coyoteTimer = this.body.grounded ? PLAYER.coyoteTime : this.coyoteTimer - dt;
    this.jumpBufferTimer = input.wasPressed(CONTROLS.jump) ? PLAYER.jumpBuffer : this.jumpBufferTimer - dt;
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      v.y = PLAYER.jumpVelocity;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      world.sfx.play('jump');
    }
    if (input.wasReleased(CONTROLS.jump) && v.y > 0) {
      v.y *= PLAYER.jumpCutMultiplier;
    }

    // --- Gravity ---
    v.y = Math.max(v.y - PLAYER.gravity * dt, -PLAYER.maxFallSpeed);

    // --- Collide and move ---
    this.body.halfWidth = PLAYER.halfWidth;
    this.body.height = this.height;
    moveBody(this.body, dt, colliders);

    // --- Model: facing = camera yaw (aim-forward shooter), flip for somersault/roll ---
    this.group.position.copy(this.body.position);
    this.model.setYaw(rig.yaw);
    this.model.setCrouch(this.crouched ? 1 : 0);

    let flip = 0;
    if (this.rollTimer > 0) {
      flip = -(1 - this.rollTimer / PLAYER.rollDuration) * TWO_PI;
    }
    this.model.setFlip(flip);

    const sprint = THREE.MathUtils.clamp(this.horizontalSpeed / PLAYER.walkSpeed, 0, 1);
    this.model.update(dt, this.horizontalSpeed, this.body.grounded, v.y, sprint);

    // Blink while invulnerable after a respawn (not during rolls, which have their own look).
    const blinking = this.invulnTimer > 0;
    this.model.setLoaded(this.fireCooldown <= 0.06);
    this.model.setVisible(!blinking || Math.floor(this.blinkTime * 12) % 2 === 0);

    this.updateHitbox();
  }

  /** Helper for debug overlays: where the body's centre sits. */
  debugCentre(): THREE.Vector3 {
    return this.centre(this.tmpCenter);
  }
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  return Math.max(target, current - maxDelta);
}
