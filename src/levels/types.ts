/**
 * levels/types.ts — the data schema for a level. Levels are plain objects, so adding
 * one means writing a new file in src/levels/ and registering it in levels/index.ts.
 */
import type { MaterialKey, ZoneThemeId } from '../theme';

export type Vec3 = [number, number, number];

/** Axis-aligned block: solid collision (optional) + a visible mesh (optional). */
export interface BlockDef {
  name?: string;
  min: Vec3;
  max: Vec3;
  material: MaterialKey;
  /** Default true. Non-solid blocks are purely visual (e.g. water, hazard stripes). */
  solid?: boolean;
  /** Default true. Invisible solid blocks act as level bounds. */
  visible?: boolean;
}

/** Decorative props, built procedurally by the builder. */
export type PropDef =
  | { type: 'palm'; at: Vec3; scale?: number }
  | { type: 'bush'; at: Vec3; scale?: number }
  | { type: 'rock'; at: Vec3; scale?: number }
  | { type: 'crate'; at: Vec3; size?: number }
  | { type: 'steamPipe'; at: Vec3; height: number }
  | { type: 'beacon'; at: Vec3 }
  | { type: 'bridgePost'; at: Vec3 }
  | { type: 'alienCore'; at: Vec3; scale?: number }
  | { type: 'canopy'; at: Vec3; scale?: number }
  | { type: 'lamp'; at: Vec3; height?: number }
  | { type: 'waterfall'; at: Vec3; width: number; height: number; face: 1 | -1 }
  /** Instanced grass blades scattered over a rectangle centred on `at` (x, y, z) of size [width, depth]. */
  | { type: 'grass'; at: Vec3; size: [number, number]; count: number }
  /** Drifting rock chunk (decorative, non-solid). */
  | { type: 'debris'; at: Vec3; scale?: number };

export interface EnemySpawnDef {
  type: 'runner' | 'turret' | 'sniper' | 'boss' | 'drone' | 'gunship' | 'skyboss';
  /** Feet position for runners, base position for turrets. */
  at: Vec3;
  /** Turret facing in radians (0 = +Z). */
  yaw?: number;
}

/** A floating power-up capsule. Shoot it to unlock the weapon. */
export interface PowerUpDef {
  type: 'upgrade' | 'shield' | 'life' | 'health';
  /** Centre of the capsule's hover point. */
  at: Vec3;
}

export interface TriggerDef {
  id: string;
  min: Vec3;
  max: Vec3;
  /** Enemies spawned the first time the player enters the box. */
  spawns?: EnemySpawnDef[];
  /** Entering this box sets the respawn checkpoint. */
  checkpoint?: Vec3;
}

export interface ZoneDef {
  id: string;
  name: string;
  /** Zone covers toZ <= z <= fromZ (levels run toward negative Z). */
  fromZ: number;
  toZ: number;
  theme: ZoneThemeId;
}

/** Steam vent: warns (glows), then bursts on a cycle and hurts anyone standing on it. */
export interface HazardDef {
  /** Centre on the floor. */
  at: Vec3;
  radius: number;
  damage: number;
  /** Seconds per cycle; the burst is the last `burst` seconds, the warning the `warn` seconds before it. */
  period: number;
  burst: number;
  warn: number;
  /** Phase offset so vents don't pulse in sync. */
  offset?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  /** Title card shown when the stage begins. */
  intro: { title: string; sub: string };
  /** Z where the stage ends (the boss arena); drives the progress strip. */
  endZ: number;
  bossLabel: string;
  spawn: Vec3;
  killPlaneY: number;
  zones: ZoneDef[];
  blocks: BlockDef[];
  props: PropDef[];
  triggers: TriggerDef[];
  /** Always-active enemies, placed at load time. */
  staticEnemies: EnemySpawnDef[];
  /** Power-up capsules, placed at load time. Collected ones stay collected until the level restarts. */
  powerUps: PowerUpDef[];
  /** Pulsing steam vents (10 damage, once per burst). */
  hazards: HazardDef[];
  /** Falling into these boxes (by feet position) kills the player, e.g. a river. */
  killVolumes: Array<{ min: Vec3; max: Vec3 }>;
}
