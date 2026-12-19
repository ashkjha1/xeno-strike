/**
 * config.ts — ALL gameplay tuning lives here.
 *
 * Units: meters, seconds. Angles are radians unless the name ends in `Deg`.
 * Visual styling (colors, textures, CRT, fog) lives in src/theme.ts instead.
 */

export type WeaponLine = 'pistol' | 'bow' | 'crossbow';
export type WeaponTier = 0 | 1 | 2;

/* ------------------------------------------------------------------ */
/* Game flow                                                           */
/* ------------------------------------------------------------------ */
export const GAME = {
  /** Fixed physics/logic step (seconds). 60 Hz. */
  fixedStep: 1 / 60,
  /** Frame delta clamp, so a tab switch never tunnels through geometry. */
  maxFrameDt: 0.1,
  /** Frame-rate cap. Rendering never exceeds this, even on 120/144 Hz displays. */
  maxFps: 60,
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
  /** Dodge roll / dash. */
  rollSpeed: 14,
  rollDuration: 0.32,
  rollCooldown: 0.45,
  /** Grace time to still jump after leaving a ledge (s). */
  /** Player hit points. At 0 the player loses a life. */
  maxHealth: 100,
  /** Brief invulnerability after taking a hit (s). */
  hitInvuln: 0.5,
  coyoteTime: 0.1,
  /** A jump pressed this long before landing still fires (s). */
  jumpBuffer: 0.12,
  /** Invulnerability frames at the start of a roll (seconds). */
  rollIFrames: 0.32,
  /** Mouse look sensitivity (radians per pixel). */
  mouseSensitivity: 0.0022,
  invertY: false,
  minPitchDeg: -35,
  maxPitchDeg: 55,
  /** Starting weapon line (the title screen overrides this). */
  defaultWeapon: 'pistol' as WeaponLine,
} as const;

/* ------------------------------------------------------------------ */
/* Third-person camera                                                 */
/* ------------------------------------------------------------------ */
export const CAMERA = {
  fovDeg: 60,
  near: 0.1,
  far: 700,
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
  line: WeaponLine;
  tier: WeaponTier;
  label: string;
  /** Single letter shown on the HUD badge. */
  badge: string;
  /** Minimum seconds between shots. */
  cooldown: number;
  /** Projectiles per trigger pull. */
  pelletCount: number;
  /** Total horizontal fan angle for multi-projectile weapons (degrees). */
  fanAngleDeg: number;
  /** Projectile speed (m/s). */
  speed: number;
  /** Projectile lifetime (s). */
  life: number;
  /** Damage per hit. */
  damage: number;
  /** Projectile look: pistol bullet, arrow, crossbow bolt, glowing fire arrow. */
  style: 'bullet' | 'arrow' | 'bolt' | 'fire';
  /** Extra enemies a projectile passes through before stopping. */
  pierce: number;
  /** Downward acceleration of the projectile (m/s²). The aim solver compensates for it. */
  gravity: number;
  /** Camera shake per trigger pull (0..1 trauma). */
  shake: number;
}

/**
 * Three weapon lines, three tiers each. Balance rule: sustained single-target DPS stays at
 * or below 8 for every tier (see `weaponDps`); upgrades add rate, volume or piercing, never raw power.
 */
const mk = (
  line: WeaponLine,
  tier: WeaponTier,
  label: string,
  badge: string,
  o: Partial<WeaponStats> & Pick<WeaponStats, 'cooldown' | 'damage' | 'speed' | 'life' | 'style'>,
): WeaponStats => ({ line, tier, label, badge, pelletCount: 1, fanAngleDeg: 0, pierce: 0, gravity: 0, shake: 0.05, ...o });

export const WEAPONS: Record<WeaponLine, readonly [WeaponStats, WeaponStats, WeaponStats]> = {
  pistol: [
    mk('pistol', 0, 'PISTOL', 'P', { cooldown: 0.28, damage: 1, speed: 110, life: 1.1, style: 'bullet', shake: 0.04 }),
    mk('pistol', 1, 'DUAL PISTOLS', 'P', { cooldown: 0.22, damage: 1, speed: 115, life: 1.1, style: 'bullet', shake: 0.045 }),
    mk('pistol', 2, 'AUTO PISTOL', 'P', { cooldown: 0.15, damage: 1, speed: 120, life: 1.1, style: 'bullet', shake: 0.05 }),
  ],
  bow: [
    mk('bow', 0, 'BOW', 'B', { cooldown: 0.55, damage: 2, speed: 62, life: 2.2, style: 'arrow', gravity: 9, shake: 0.05 }),
    mk('bow', 1, 'TWIN BOW', 'B', { cooldown: 0.55, damage: 2, speed: 64, life: 2.2, style: 'arrow', gravity: 9, pelletCount: 2, fanAngleDeg: 5, shake: 0.06 }),
    mk('bow', 2, 'FIRE BOW', 'B', { cooldown: 0.75, damage: 2, speed: 66, life: 2.2, style: 'fire', gravity: 9, pelletCount: 3, fanAngleDeg: 10, shake: 0.07 }),
  ],
  crossbow: [
    mk('crossbow', 0, 'CROSSBOW', 'X', { cooldown: 0.8, damage: 3, speed: 95, life: 1.6, style: 'bolt', gravity: 1.5, pierce: 1, shake: 0.08 }),
    mk('crossbow', 1, 'WAR CROSSBOW', 'X', { cooldown: 0.7, damage: 3, speed: 100, life: 1.6, style: 'bolt', gravity: 1.5, pierce: 2, shake: 0.09 }),
    mk('crossbow', 2, 'HEAVY CROSSBOW', 'X', { cooldown: 0.7, damage: 4, speed: 105, life: 1.6, style: 'bolt', gravity: 1.5, pierce: 3, shake: 0.11 }),
  ],
};

/** Blurbs for the title-screen weapon cards. */
export const WEAPON_INFO: Record<WeaponLine, { name: string; blurb: string; icon: string }> = {
  pistol: { name: 'PISTOL', blurb: 'Fast and accurate. Upgrades: dual, then auto.', icon: 'P' },
  bow: { name: 'BOW & ARROW', blurb: 'Arcing arrows. Upgrades: twin, then fire volleys.', icon: 'B' },
  crossbow: { name: 'CROSSBOW', blurb: 'Heavy bolts that pierce. Upgrades pierce more.', icon: 'X' },
};

export const WEAPON_LINES: readonly WeaponLine[] = ['pistol', 'bow', 'crossbow'];

/** Sustained single-target damage per second (all projectiles hit). */
export function weaponDps(w: WeaponStats): number {
  return (w.damage * w.pelletCount) / w.cooldown;
}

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
  /** Damage to the player on contact. */
  touchDamage: 20,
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
  /** Damage per bullet. */
  shotDamage: 10,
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
  shotDamage: 30,
  score: 250,
} as const;

/**
 * Stage-end defense wall boss. Two destructible turrets guard a glowing core.
 * While either turret lives, the core is shielded and only sparks off it.
 * Below `phase2Fraction` of its health the core adds aimed bursts.
 */
export const BOSS = {
  coreHp: 20,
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
  ringDamage: 20,
  aimedDamage: 25,
  /** Seconds of explosion shown before the results screen opens. */
  clearDelay: 1.5,
  /** The core only attacks within this distance (m). */
  attackRange: 60,
  score: 2000,
} as const;

/** Bomber drone: hovers over the player, telegraphs, then dives. */
export const DRONE = {
  hp: 1,
  touchDamage: 25,
  halfSize: 0.55,
  speed: 9,
  hoverHeight: 6.5,
  orbitRadius: 5,
  aggroRange: 70,
  hoverMin: 1.8,
  hoverMax: 3.2,
  telegraphTime: 0.6,
  diveSpeed: 21,
  diveMaxTime: 1.6,
  recoverSpeed: 9,
  score: 150,
} as const;

/** Gunship: tough flyer that holds station ahead of the player and fires aimed bursts. */
export const GUNSHIP = {
  hp: 8,
  touchDamage: 30,
  shotDamage: 12,
  halfExtents: [1.5, 0.7, 1.9] as [number, number, number],
  speed: 7,
  altitude: 5.5,
  stationAhead: 20,
  swayAmplitude: 8,
  aggroRange: 80,
  burstCooldown: 3.0,
  burstCount: 3,
  burstInterval: 0.22,
  telegraphTime: 0.5,
  shotSpeed: 24,
  score: 500,
} as const;

/** Sky carrier boss: two hardpoints guard a reactor; launches drones. */
export const SKY_BOSS = {
  coreHp: 28,
  coreHalf: 1.2,
  /** Hardpoint turrets, relative to the reactor. */
  guardOffsets: [
    [-8, -1.5, 3],
    [8, -1.5, 3],
  ],
  phase2Fraction: 0.5,
  fanShots: 9,
  fanCooldown: 3.0,
  aimedBurst: 4,
  aimedInterval: 0.16,
  aimedCooldown: 2.2,
  shotSpeed: 24,
  shotLife: 6,
  fanDamage: 25,
  aimedDamage: 30,
  droneCooldown: 6.5,
  maxDrones: 3,
  attackRange: 75,
  clearDelay: 1.8,
  score: 4000,
} as const;

/** Difficulty presets (selected on the title screen). */
export const DIFFICULTY = {
  easy: { label: 'EASY', lives: 5, cooldown: 1.35, shotSpeed: 0.85, speed: 0.88, damage: 0.7 },
  normal: { label: 'NORMAL', lives: 3, cooldown: 1, shotSpeed: 1, speed: 1, damage: 1 },
  hard: { label: 'HARD', lives: 2, cooldown: 0.75, shotSpeed: 1.15, speed: 1.12, damage: 1.3 },
} as const;
export type DifficultyDef = { label: string; lives: number; cooldown: number; shotSpeed: number; speed: number; damage: number };

/** Game-feel tuning. */
export const FEEL = {
  /** Sim slows to this fraction for hitStop seconds after a kill. */
  hitStopScale: 0.12,
  hitStopKill: 0.05,
  hitStopBoss: 0.14,
  comboWindow: 3,
  comboMax: 4,
  comboStep: 3,
  /** Chance that a killed runner drops a shield capsule. */
  runnerDropChance: 0.1,
  /** Chance that a killed runner / drone leaves a health pack. */
  runnerHealthChance: 0.04,
  droneHealthChance: 0.03,
  /** HP restored by a health pack. */
  healthPackHeal: 20,
  shieldInvuln: 1.2,
  /** Score thresholds that award an extra life. */
  extraLifeEvery: 15000,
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
  fullscreen: ['KeyF'],
  debug: ['Backquote'],
  godMode: ['KeyG'],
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
