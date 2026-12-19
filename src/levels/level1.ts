/**
 * level1.ts — Level 1 "Jungle Outpost → Base Perimeter".
 *
 * The course runs toward negative Z. Layout, from the start:
 *   z   10 … -60  Jungle outpost: ledges, a high platform, cover, runners
 *   z  -60 … -74  River with a plank bridge (falling in = death)
 *   z  -74 … -150 Base perimeter: bunkers with turrets, hazard barrier, boss wall
 *   z ≈ -132      Stage-end defense wall: the boss (core + 2 guard turrets)
 *
 * Coordinates: x across, y up (metres), feet at y = 0 on the ground.
 */
import type { LevelDef } from './types';

const jungleStart = 10;

export const level1: LevelDef = {
  id: 'level1',
  name: 'Level 1 — Jungle to Base',
  intro: { title: 'STAGE 1', sub: 'JUNGLE TO BASE' },
  endZ: -132,
  bossLabel: 'DEFENSE CORE',
  spawn: [0, 0, jungleStart - 3],
  killPlaneY: -8,

  zones: [
    { id: 'outpost', name: 'JUNGLE OUTPOST', fromZ: jungleStart, toZ: -74, theme: 'jungle' },
    { id: 'perimeter', name: 'BASE PERIMETER', fromZ: -74, toZ: -150, theme: 'base' },
  ],

  blocks: [
    // ---- Bounds (invisible, solid) ----
    { name: 'bound-left', min: [-17.5, -1, -150], max: [-16.5, 12, jungleStart], material: 'concrete', visible: false },
    { name: 'bound-right', min: [16.5, -1, -150], max: [17.5, 12, jungleStart], material: 'concrete', visible: false },

    // ---- Jungle ground and bridge ----
    { name: 'jungle-ground', min: [-16, -1, -60], max: [16, 0, jungleStart], material: 'jungleGround' },
    { name: 'bridge-deck', min: [-3, -0.6, -74], max: [3, 0, -60], material: 'woodPlank' },
    { name: 'river', min: [-16, -1.4, -74], max: [16, -0.6, -60], material: 'water', solid: false },

    // ---- Jungle cliffs and cover ----
    { name: 'ledge-A', min: [-14, 0, -18], max: [-4, 1.8, -12], material: 'mossStone' },
    { name: 'ledge-B', min: [4, 0, -26], max: [12, 1.8, -20], material: 'mossStone' },
    { name: 'step-rock', min: [-4, 0, -32], max: [4, 1.8, -28], material: 'mossStone' },
    { name: 'high-platform', min: [-8, 0, -38], max: [8, 3.6, -32], material: 'mossStone' },
    { name: 'cover-sandbags-1', min: [-8, 0, -6], max: [-4, 1.0, -5], material: 'sandbag' },
    { name: 'cover-sandbags-2', min: [5, 0, -8], max: [9, 1.0, -7], material: 'sandbag' },
    { name: 'cover-crate', min: [-1, 0, -12], max: [1, 1.2, -10], material: 'woodPlank' },

    // ---- Jungle: raised catwalk (high route) beside the low path, with stepped access ----
    { name: 'catwalk-step-1', min: [9, 0, -39.4], max: [15, 0.7, -37.8], material: 'woodPlank' },
    { name: 'catwalk-step-2', min: [9, 0, -41], max: [15, 1.4, -39.4], material: 'woodPlank' },
    { name: 'catwalk', min: [9, 0, -58], max: [15, 2.3, -41], material: 'woodPlank' },
    { name: 'catwalk-rail', min: [8.9, 2.3, -58], max: [9.1, 3.1, -41], material: 'woodPlank', solid: false },
    // Left ledge chain climbing to a lookout
    { name: 'ledge-C', min: [-14, 0, -47], max: [-9, 0.8, -44], material: 'mossStone' },
    { name: 'ledge-D', min: [-14, 0, -54], max: [-8, 1.6, -49], material: 'mossStone' },
    { name: 'log-1', min: [-2, 0, -52.6], max: [2.5, 0.8, -51.8], material: 'woodPlank' },
    { name: 'log-2', min: [-4.5, 0, -22], max: [-1.5, 0.7, -21.2], material: 'woodPlank' },

    // ---- Base perimeter ----
    { name: 'base-floor', min: [-16, -1, -150], max: [16, 0, -74], material: 'concrete' },
    { name: 'bunker-A', min: [-10, 0, -86], max: [-4, 3.2, -80], material: 'steelPlate' },
    { name: 'bunker-A-stripe', min: [-10, 3.2, -86], max: [-4, 3.3, -80], material: 'hazardStripe', solid: false },
    { name: 'bunker-B', min: [5, 0, -94], max: [11, 2.6, -88], material: 'steelPlate' },
    { name: 'bunker-B-stripe', min: [5, 2.6, -94], max: [11, 2.7, -88], material: 'hazardStripe', solid: false },
    { name: 'barrier-left', min: [-16, 0, -100], max: [-2, 1.0, -99], material: 'hazardStripe' },
    { name: 'barrier-right', min: [2, 0, -100], max: [16, 1.0, -99], material: 'hazardStripe' },
    { name: 'vent-left', min: [-16.45, 1, -112], max: [-16.4, 2.2, -106], material: 'ventGlow', solid: false },
    { name: 'vent-right', min: [16.4, 1, -122], max: [16.45, 2.2, -116], material: 'ventGlow', solid: false },

    // ---- Base: gantry over the barrier, container cover, arena pillars ----
    { name: 'gantry-step-1', min: [-15.5, 0, -91], max: [-11, 0.7, -89.5], material: 'steelPlate' },
    { name: 'gantry-step-2', min: [-15.5, 0, -92.6], max: [-11, 1.4, -91], material: 'steelPlate' },
    { name: 'gantry', min: [-15.5, 0, -108], max: [-11, 2.3, -92.6], material: 'steelPlate' },
    { name: 'gantry-stripe', min: [-15.5, 2.3, -108], max: [-11, 2.4, -92.6], material: 'hazardStripe', solid: false },
    { name: 'container-1', min: [-3, 0, -92], max: [1, 2.0, -89.5], material: 'steelPlate' },
    { name: 'container-1-stripe', min: [-3, 2.0, -92], max: [1, 2.1, -89.5], material: 'hazardStripe', solid: false },
    { name: 'container-2', min: [-7, 0, -119], max: [-3, 2.0, -116.5], material: 'steelPlate' },
    { name: 'container-2-stripe', min: [-7, 2.0, -119], max: [-3, 2.1, -116.5], material: 'hazardStripe', solid: false },
    { name: 'pillar-l1', min: [-10.5, 0, -125], max: [-9, 5, -123.5], material: 'concrete' },
    { name: 'pillar-r1', min: [9, 0, -125], max: [10.5, 5, -123.5], material: 'concrete' },
    { name: 'pillar-l2', min: [-10.5, 0, -128.5], max: [-9, 5, -127], material: 'concrete' },
    { name: 'pillar-r2', min: [9, 0, -128.5], max: [10.5, 5, -127], material: 'concrete' },

    // ---- Stage-end defense wall ----
    { name: 'defense-wall', min: [-16, 0, -134], max: [16, 7, -132], material: 'steelPlate' },
    { name: 'defense-wall-band', min: [-16, 5.5, -132], max: [16, 5.8, -131.8], material: 'hazardStripe', solid: false },
  ],

  props: [
    // Jungle dressing
    { type: 'palm', at: [-12.5, 0, 6], scale: 1.1 },
    { type: 'palm', at: [13, 0, 4], scale: 1 },
    { type: 'palm', at: [-13, 0, -2], scale: 0.9 },
    { type: 'palm', at: [13, 0, -14], scale: 1.2 },
    { type: 'palm', at: [-13, 0, -44], scale: 1.1 },
    { type: 'palm', at: [13, 0, -50], scale: 1 },
    { type: 'bush', at: [-9, 0, -2], scale: 1.2 },
    { type: 'bush', at: [9, 0, -3], scale: 1 },
    { type: 'bush', at: [-10, 0, -30], scale: 1.4 },
    { type: 'bush', at: [10, 0, -40], scale: 1.1 },
    { type: 'rock', at: [-6, 0, -24], scale: 1 },
    { type: 'rock', at: [7, 0, -2], scale: 0.8 },
    { type: 'canopy', at: [-26, 9, -20], scale: 2 },
    { type: 'canopy', at: [24, 10, -36], scale: 2.4 },
    { type: 'canopy', at: [-24, 11, -62], scale: 2.2 },
    { type: 'canopy', at: [22, 9, -92], scale: 2.6 },
    { type: 'crate', at: [-5.2, 0, -5.5], size: 0.6 },
    { type: 'bridgePost', at: [-3.4, 0, -60.5] },
    { type: 'bridgePost', at: [3.4, 0, -60.5] },
    { type: 'bridgePost', at: [-3.4, 0, -73.5] },
    { type: 'bridgePost', at: [3.4, 0, -73.5] },

    // Grass fields
    { type: 'grass', at: [-12, 0, -4], size: [8, 16], count: 380 },
    { type: 'grass', at: [12, 0, -4], size: [8, 16], count: 380 },
    { type: 'grass', at: [-12, 0, -30], size: [8, 22], count: 420 },
    { type: 'grass', at: [12, 0, -26], size: [8, 22], count: 420 },
    { type: 'grass', at: [-12, 0, -52], size: [8, 14], count: 300 },
    { type: 'grass', at: [0, 0, -30], size: [10, 40], count: 260 },
    { type: 'grass', at: [0, 0, 0], size: [10, 14], count: 160 },

    // Base dressing
    // Waterfall feeding the river from the left cliff
    { type: 'waterfall', at: [-18.2, 0, -67], width: 5, height: 9, face: 1 },
    { type: 'lamp', at: [-14.6, 0, -80], height: 4 },
    { type: 'lamp', at: [14.6, 0, -80], height: 4 },
    { type: 'lamp', at: [-14.6, 0, -92], height: 4 },
    { type: 'lamp', at: [14.6, 0, -92], height: 4 },
    { type: 'lamp', at: [-14.6, 0, -104], height: 4 },
    { type: 'lamp', at: [14.6, 0, -104], height: 4 },
    { type: 'lamp', at: [-14.6, 0, -116], height: 4 },
    { type: 'lamp', at: [14.6, 0, -116], height: 4 },
    { type: 'lamp', at: [-14.6, 0, -126], height: 4 },
    { type: 'lamp', at: [14.6, 0, -126], height: 4 },
    { type: 'steamPipe', at: [-14, 0, -84], height: 4.5 },
    { type: 'steamPipe', at: [-14, 0, -110], height: 5.5 },
    { type: 'steamPipe', at: [14, 0, -102], height: 4 },
    { type: 'steamPipe', at: [14, 0, -124], height: 5 },
    { type: 'beacon', at: [-4.5, 3.6, -80.5] },
    { type: 'beacon', at: [10.5, 3.0, -93.5] },
    { type: 'beacon', at: [-15, 7.5, -133] },
    { type: 'beacon', at: [15, 7.5, -133] },
  ],

  triggers: [
    // Jungle: runners charge from the far end of the outpost
    {
      id: 'jungle-charge-1',
      min: [-16, 0, -8],
      max: [16, 8, -6],
      spawns: [
        { type: 'runner', at: [-7, 0, -46] },
        { type: 'runner', at: [7, 0, -48] },
      ],
    },
    // Two runners on the ledges; they leap down at the player
    {
      id: 'jungle-ledges',
      min: [-16, 0, -22],
      max: [16, 8, -20],
      spawns: [
        { type: 'runner', at: [-8, 1.9, -15] },
        { type: 'runner', at: [9, 1.9, -23] },
      ],
    },
    // Checkpoint before the bridge
    { id: 'checkpoint-jungle', min: [-16, 0, -47], max: [16, 8, -43], checkpoint: [0, 0, -44] },
    // Bridge crossing: runners from the base side
    {
      id: 'bridge-ambush',
      min: [-16, 0, -56],
      max: [16, 8, -52],
      spawns: [
        { type: 'runner', at: [-12, 0, -80] },
        { type: 'runner', at: [12, 0, -82] },
        { type: 'drone', at: [-6, 7, -86] },
        { type: 'drone', at: [6, 7, -90] },
      ],
    },
    // Checkpoint at the base entrance
    { id: 'checkpoint-base', min: [-16, 0, -78], max: [16, 8, -76], checkpoint: [0, 0, -77] },
    // Barrier: runners drop in beyond the hazard barrier
    {
      id: 'barrier-push',
      min: [-16, 0, -98],
      max: [16, 8, -96],
      spawns: [
        { type: 'runner', at: [-9, 0, -112] },
        { type: 'runner', at: [9, 0, -112] },
        { type: 'gunship', at: [0, 8, -124] },
      ],
    },
    // Checkpoint just before the boss wall
    { id: 'checkpoint-barrier', min: [-4, 0, -104], max: [4, 8, -102], checkpoint: [0, 0, -104] },
    // Stepping into the arena wakes the defense boss (once)
    {
      id: 'boss-arena',
      min: [-16, 0, -118],
      max: [16, 8, -112],
      spawns: [{ type: 'boss', at: [0, 4.2, -131.2] }],
    },
  ],

  staticEnemies: [
    // Bunker turrets: always on, invulnerable while armored
    { type: 'turret', at: [-7, 3.2, -83], yaw: 0 },
    { type: 'turret', at: [8, 2.7, -91], yaw: 0 },
    // Snipers on high ground: the high platform overlooks the jungle path...
    { type: 'sniper', at: [-3, 3.6, -35.5], yaw: 0 },
    // ...and the base bunker line, covering the barrier gap
    { type: 'sniper', at: [-9, 3.2, -81.5], yaw: 0 },
  ],

  powerUps: [
    { type: 'upgrade', at: [-6, 2.8, -14] },
    { type: 'upgrade', at: [7, 3.0, -24] },
    { type: 'upgrade', at: [0, 3.2, -112] },
    // Health packs: walk over to restore 20 HP
    { type: 'health', at: [0, 0.9, -16] },
    { type: 'health', at: [6, 0.9, -44] },
    { type: 'health', at: [0, 0.9, -78] },
    { type: 'health', at: [-5, 0.9, -108] },
  ],

  hazards: [
    { at: [0, 0, -82], radius: 1.4, damage: 10, period: 3.2, burst: 1, warn: 0.8 },
    { at: [-2, 0, -95], radius: 1.4, damage: 10, period: 3.2, burst: 1, warn: 0.8, offset: 1.1 },
    { at: [3, 0, -108], radius: 1.4, damage: 10, period: 3.2, burst: 1, warn: 0.8, offset: 2.2 },
    { at: [-3, 0, -113], radius: 1.4, damage: 10, period: 3.6, burst: 1, warn: 0.8, offset: 0.5 },
  ],

  killVolumes: [
    // River: anything that falls below the bridge deck level in its span dies.
    { min: [-16, -6, -74], max: [16, -0.5, -60] },
  ],
};
