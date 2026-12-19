/**
 * config.ts — ALL gameplay tuning lives here.
 *
 * Units: meters, seconds. Angles are radians unless the name ends in `Deg`.
 * Visual styling (colors, textures, CRT, fog) lives in src/theme.ts instead.
 */

export type WeaponId = 'rifle' | 'spread' | 'machine' | 'laser';

/* ------------------------------------------------------------------ */
/* Game flow                                                           */
/* ------------------------------------------------------------------ */
export const GAME = {
  /** Fixed physics/logic step (seconds). 60 Hz. */
  fixedStep: 1 / 60,
  /** Frame delta clamp, so a tab switch never tunnels through geometry. */
  maxFrameDt: 0.1,
  startLives: 3,
  /** Seconds between death and respawn at the last checkpoint. */
  respawnDelay: 1.2,
  /** Blinking invulnerability after a respawn (seconds). */
  respawnInvulnerability: 2.0,
  /** Falling below this Y kills the player (catch-all). */
  killPlaneY: -8,
  /** Debug/QA: start with god mode on. Toggle in-game with the G key. */
  startGodMode: false,
  /** Seconds a zone banner stays on screen. */
  zoneBannerSeconds: 2.5,
} as const;

/* ------------------------------------------------------------------ */
/* Player                                                              */
/* ------------------------------------------------------------------ */
export const PLAYER = {
  /** Half of the square footprint of the hitbox (m). */
  halfWidth: 0.34,
  standHeight: 1.8,
  crouchHeight: 1.0,
  walkSpeed: 7.5,
  crouchSpeedMultiplier: 0.4,
  /** High accel = snappy, near-zero inertia (Contra feel). */
  groundAccel: 90,
  airAccel: 32,
  gravity: 30,
  maxFallSpeed: 42,
  /** Apex ≈ v² / 2g ≈ 2.4 m with the values below. */
  jumpVelocity: 12,
  /** Releasing Space while rising multiplies vertical speed by this (variable jump). */
  jumpCutMultiplier: 0.45,
  somersaultDuration: 0.6,
  /** Dodge roll / dash. */
  rollSpeed: 14,
  rollDuration: 0.32,
  rollCooldown: 0.45,
  /** Invulnerability frames at the start of a roll (seconds). */
  rollIFrames: 0.32,
  /** Mouse look sensitivity (radians per pixel). */
  mouseSensitivity: 0.0022,
  invertY: false,
  minPitchDeg: -35,
  maxPitchDeg: 55,
  /** Starting weapon, also what you get back after dying. */
  defaultWeapon: 'rifle' as WeaponId,
} as const;

/* ------------------------------------------------------------------ */
/* Third-person camera                                                 */
/* ------------------------------------------------------------------ */
export const CAMERA = {
  fovDeg: 60,
  near: 0.1,
  far: 260,
  /** Distance behind the pivot (m). */
  distance: 4.6,
  /** Never pull the camera closer than this when a wall is hit. */
  minDistance: 1.1,
  /** Offset to the right of the player, so the crosshair clears the head. */
  shoulderOffset: 0.85,
  /** Pivot height above the feet while standing / crouching. */
  pivotHeightStand: 1.55,
  pivotHeightCrouch: 1.0,
  /** Exponential smoothing rate for camera follow (higher = tighter). */
  followStiffness: 18,
  /** Gap kept between the camera and any wall it collides with (m). */
  collisionPadding: 0.2,
  /** Screen-shake strength cap (m) and decay (per second). */
  shakeMaxOffset: 0.32,
  shakeDecayPerSec: 1.8,
  shakeGunfire: 0.05,
  shakeHurt: 0.55,
  shakeExplosion: 0.7,
} as const;

/* ------------------------------------------------------------------ */
/* Soft aim assist (bullet magnetism)                                  */
/* ------------------------------------------------------------------ */
export const AIM_ASSIST = {
  enabled: true,
  /** Half-angle of the screen-space cone around the crosshair (degrees). */
  coneAngleDeg: 3.5,
  /** Targets beyond this distance are ignored (m). */
  maxRange: 70,
  /** 0 = no snap, 1 = aim point fully pulled onto the target centre. */
  magnetStrength: 0.6,
  /** Only lock targets with a clear line of sight (no solid cover between). */
  requireLineOfSight: true,
  /** Maximum distance a crosshair ray is traced for world hits (m). */
  traceRange: 160,
} as const;

/* ------------------------------------------------------------------ */
/* Weapons                                                             */
/* ------------------------------------------------------------------ */
export interface WeaponStats {
  id: WeaponId;
  label: string;
  /** Single letter shown on the HUD badge. */
  badge: string;
  /** Minimum seconds between shots. */
  cooldown: number;
  /** Projectiles per trigger pull. */
  pelletCount: number;
  /** Total horizontal fan angle for multi-pellet weapons (degrees). */
  fanAngleDeg: number;
  /** Projectile speed (m/s). */
  speed: number;
  /** Projectile lifetime (s). */
  life: number;
  /** Damage per hit. */
  damage: number;
  /** Visual style: 'tracer' (thin streak), 'orb' (glowing ball), or 'beam' (instant piercing laser). */
  style: 'tracer' | 'orb' | 'beam';
  /** Beam range (m). Only used by 'beam' weapons. */
  range?: number;
  /** Hold the fire button to keep shooting. */
  automatic: boolean;
  /** Camera shake per trigger pull (0..1 trauma). */
  shake: number;
}

export const WEAPONS: Record<WeaponId, WeaponStats> = {
  rifle: {
    id: 'rifle',
    label: 'RIFLE',
    badge: 'R',
    cooldown: 0.14,
    pelletCount: 1,
    fanAngleDeg: 0,
    speed: 95,
    life: 1.2,
    damage: 1,
    style: 'tracer',
    automatic: true,
    shake: 0.05,
  },
  spread: {
    id: 'spread',
    label: 'SPREAD',
    badge: 'S',
    cooldown: 0.42,
    pelletCount: 5,
    fanAngleDeg: 24,
    speed: 46,
    life: 0.85,
    damage: 1,
    style: 'orb',
    automatic: false,
    shake: 0.09,
  },
  machine: {
    id: 'machine',
    label: 'MACHINE GUN',
    badge: 'M',
    cooldown: 0.07,
    pelletCount: 1,
    fanAngleDeg: 0,
    speed: 110,
    life: 1.0,
    damage: 1,
    style: 'tracer',
    automatic: true,
    shake: 0.035,
  },
  laser: {
    id: 'laser',
    label: 'LASER',
    badge: 'L',
    cooldown: 0.3,
    pelletCount: 1,
    fanAngleDeg: 0,
    speed: 0,
    life: 0,
    damage: 2,
    style: 'beam',
    range: 120,
    automatic: true,
    shake: 0.08,
  },
};

/* ------------------------------------------------------------------ */
/* Power-up capsules                                                   */
/* ------------------------------------------------------------------ */
export const POWERUP = {
  /** Half-size of the capsule hitbox (m). Player bullets must hit it to collect. */
  halfSize: 0.5,
  /** Bobbing amplitude (m) and speed (rad/s). */
  bobAmplitude: 0.25,
  bobSpeed: 2.0,
  /** Halo spin speed (rad/s). */
  haloSpin: 2.2,
  /** Pod spin speed (rad/s). */
  podSpin: 0.8,
} as const;

/* ------------------------------------------------------------------ */
/* Enemies                                                             */
/* ------------------------------------------------------------------ */
export const RUNNER = {
  hp: 2,
  halfWidth: 0.36,
  height: 1.75,
  speed: 6.2,
  /** Chases the player once within this distance (m). */
  aggroRadius: 55,
  jumpVelocity: 10.5,
  /** Jumps off ledges toward the player when the player is this far below (m). */
  leapBelowHeight: 1.5,
  leapRange: 12,
  jumpCooldown: 0.9,
  /** When blocked by a wall, slide sideways around it for this long (s). */
  sidestepSeconds: 1.2,
  score: 100,
} as const;

export const TURRET = {
  hp: 6,
  /** Half extents of the turret housing hitbox. */
  halfExtents: [0.6, 0.6, 0.6] as [number, number, number],
  /** Detection distance (m). */
  detectRange: 34,
  /** Wind-up before the armor starts opening (s). */
  openDelay: 0.5,
  /** Time to fully open the armor plates (s). */
  openTime: 0.8,
  /** Time to close the armor after losing sight of the player (s). */
  closeTime: 0.6,
  /** Seconds without line of sight before the turret closes up. */
  loseSightTime: 1.4,
  /** Yaw/pitch slew speed (rad/s). */
  traverseSpeed: 2.4,
  maxPitchDeg: 60,
  burstCount: 3,
  burstInterval: 0.14,
  /** Seconds between bursts. */
  cooldown: 1.9,
  /** Random aim error per shot (degrees). */
  aimErrorDeg: 3.5,
  score: 500,
} as const;

/**
 * Sniper: stationary elevated marksman. When it sees the player it shows a red
 * laser sight for `telegraphTime` seconds, then fires a fast glowing shot. Breaking
 * line of sight cancels the shot.
 */
export const SNIPER = {
  hp: 2,
  halfWidth: 0.36,
  height: 1.9,
  /** Sees the player within this distance (m). */
  detectRange: 70,
  /** Rifle slew speed while tracking (rad/s). */
  traverseSpeed: 1.6,
  maxPitchDeg: 45,
  /** Seconds the red sight is shown before the shot. */
  telegraphTime: 1.1,
  /** Seconds between shots. */
  cooldown: 2.4,
  /** Random aim error (degrees). Small, so the telegraph is fair but dodgeable. */
  aimErrorDeg: 1.2,
  shotSpeed: 42,
  shotLife: 4,
  shotDamage: 1,
  score: 250,
} as const;

/**
 * Stage-end defense wall boss. Two destructible turrets guard a glowing core.
 * While either turret lives, the core is shielded and only sparks off it.
 * Below `phase2Fraction` of its health the core adds aimed bursts.
 */
export const BOSS = {
  coreHp: 14,
  /** Half extents of the core's hitbox (m). */
  coreHalf: 0.9,
  /** Guard turret positions, relative to the core. */
  guardOffsets: [
    [-6, -1.8, 0],
    [6, -1.8, 0],
  ],
  phase2Fraction: 0.5,
  /** Ring of shots fired toward the player's side (every `ringCooldown` seconds). */
  ringShots: 7,
  ringCooldown: 2.6,
  /** Phase 2 aimed bursts. */
  aimedBurst: 3,
  aimedInterval: 0.18,
  aimedCooldown: 2.0,
  shotSpeed: 26,
  shotLife: 5,
  shotDamage: 1,
  /** Seconds of explosion shown before the results screen opens. */
  clearDelay: 1.5,
  /** The core only attacks within this distance (m). */
  attackRange: 60,
  score: 2000,
} as const;

/** Enemy bullets: neon orange-red energy spheres with a pulsing core. */
export const ENEMY_SHOT = {
  speed: 22,
  life: 4,
  damage: 1,
  radius: 0.22,
} as const;

/* ------------------------------------------------------------------ */
/* Audio                                                               */
/* ------------------------------------------------------------------ */
export const AUDIO = {
  enabled: true,
  masterVolume: 0.35,
} as const;

/* ------------------------------------------------------------------ */
/* Controls (KeyboardEvent.code values, layout-independent)            */
/* ------------------------------------------------------------------ */
/**
 * On-screen touch controls. Each button drives a virtual key code, so it shares the
 * keyboard bindings below. Fire is the exception: it counts as the left mouse button.
 */
export const TOUCH = {
  fire: 'TouchFire',
  roll: 'TouchRoll',
  jump: 'TouchJump',
  crouch: 'TouchCrouch',
  pause: 'TouchPause',
  /** Look sensitivity multiplier applied to drag pixels. */
  lookScale: 1.2,
  /** Joystick travel radius (px). Deadzone is a fraction of that radius. */
  joystickRadius: 56,
  deadzone: 0.18,
} as const;

export const CONTROLS = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['Space', TOUCH.jump],
  roll: ['ShiftLeft', 'ShiftRight', TOUCH.roll],
  crouch: ['KeyC', 'ControlLeft', 'ControlRight', TOUCH.crouch],
  pause: ['KeyP', 'Escape', TOUCH.pause],
  crt: ['KeyV'],
  debug: ['Backquote'],
  godMode: ['KeyG'],
  weapon1: ['Digit1'],
  weapon2: ['Digit2'],
  weapon3: ['Digit3'],
  weapon4: ['Digit4'],
  restart: ['KeyR', 'Enter'],
} as const;

/** Mouse buttons: 0 = fire (left), 2 = roll (right). */
export const MOUSE = {
  fire: 0,
  roll: 2,
} as const;

/* ------------------------------------------------------------------ */
/* 3D Debug mode                                                       */
/* ------------------------------------------------------------------ */
export const DEBUG = {
  startEnabled: false,
  colors: {
    playerBox: 0x33ff66,
    playerIFrames: 0x33ffff,
    enemyBox: 0xff3333,
    projectile: 0xffff33,
    levelCollider: 0x3388ff,
    aimRay: 0xffffff,
    muzzleLine: 0xffa500,
    assistCone: 0x00ffaa,
    aggroRing: 0xff66aa,
    trigger: 0x66ffcc,
    killVolume: 0xff00ff,
  },
  showLevelColliders: true,
  showAimRays: true,
  showAssistCone: true,
  showAggroRings: true,
  showTriggers: true,
  showCheckpoints: true,
} as const;
