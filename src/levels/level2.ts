/**
 * level2.ts — Stage 2 "Sky Bridge". A suspended bridge above the clouds, with open
 * gaps (falling = death), flying drones and gunships, and the Sky Carrier at the end.
 *
 * Runs toward negative Z like stage 1. Deck top is y = 0.
 *   z   10 … -22   Launch deck
 *   z  -26 … -52   Cover deck (drones)
 *   z  -56 … -90   Gunship span, turret + sniper towers
 *   z  -94 … -126  Approach (runners, second gunship)
 *   z -126 … -168  Carrier arena: reactor at z ≈ -150
 */
import type { LevelDef } from './types';

const start = 10;

export const level2: LevelDef = {
  id: 'level2',
  name: 'Level 2 — Sky Bridge',
  intro: { title: 'STAGE 2', sub: 'SKY BRIDGE' },
  endZ: -150,
  bossLabel: 'SKY CARRIER',
  spawn: [0, 0, start - 3],
  killPlaneY: -8,

  zones: [
    { id: 'launch', name: 'SKY BRIDGE', fromZ: start, toZ: -125, theme: 'sky' },
    { id: 'arena', name: 'CARRIER ARENA', fromZ: -125, toZ: -170, theme: 'sky' },
  ],

  blocks: [
    { name: 'deck-1', min: [-6, -1.2, -22], max: [6, 0, 10], material: 'bridgeDeck' },
    { name: 'rail-l-1', min: [-6.2, 0, -22], max: [-6, 1.0, 10], material: 'steelPlate' },
    { name: 'rail-r-1', min: [6, 0, -22], max: [6.2, 1.0, 10], material: 'steelPlate' },
    { name: 'deck-2', min: [-6, -1.2, -52], max: [6, 0, -26.5], material: 'bridgeDeck' },
    { name: 'rail-l-2', min: [-6.2, 0, -52], max: [-6, 1.0, -26.5], material: 'steelPlate' },
    { name: 'rail-r-2', min: [6, 0, -52], max: [6.2, 1.0, -26.5], material: 'steelPlate' },
    { name: 'deck-3', min: [-6, -1.2, -90], max: [6, 0, -56.5], material: 'bridgeDeck' },
    { name: 'rail-l-3', min: [-6.2, 0, -90], max: [-6, 1.0, -56.5], material: 'steelPlate' },
    { name: 'rail-r-3', min: [6, 0, -90], max: [6.2, 1.0, -56.5], material: 'steelPlate' },
    { name: 'deck-4', min: [-6, -1.2, -126], max: [6, 0, -94.5], material: 'bridgeDeck' },
    { name: 'rail-l-4', min: [-6.2, 0, -126], max: [-6, 1.0, -94.5], material: 'steelPlate' },
    { name: 'rail-r-4', min: [6, 0, -126], max: [6.2, 1.0, -94.5], material: 'steelPlate' },
    { name: 'deck-5', min: [-12.5, -1.2, -168], max: [12.5, 0, -126], material: 'bridgeDeck' },
    { name: 'rail-l-5', min: [-12.7, 0, -168], max: [-12.5, 1.0, -126], material: 'steelPlate' },
    { name: 'rail-r-5', min: [12.5, 0, -168], max: [12.7, 1.0, -126], material: 'steelPlate' },
    { name: 'bound-back', min: [-14, -1, 11], max: [14, 12, 12], material: 'steelPlate', visible: false },
    { name: 'bound-end', min: [-14, -1, -169], max: [14, 16, -168], material: 'steelPlate', visible: false },
    { name: 'arena-wall-l', min: [-12.7, 0, -168], max: [-12.5, 12, -126], material: 'steelPlate', visible: false },
    { name: 'arena-wall-r', min: [12.5, 0, -168], max: [12.7, 12, -126], material: 'steelPlate', visible: false },
    { name: 'sandbag-a', min: [-4, 0, -8], max: [-1, 1.0, -7], material: 'sandbag' },
    { name: 'crate-b', min: [2, 0, -14], max: [4, 1.4, -12], material: 'woodPlank' },
    { name: 'raised-c', min: [-5, 0, -38], max: [-1, 1.6, -34], material: 'steelPlate' },
    { name: 'raised-d', min: [1, 0, -44], max: [5, 2.2, -40], material: 'steelPlate' },
    { name: 'sandbag-e', min: [-3, 0, -66], max: [2, 1.0, -65], material: 'sandbag' },
    { name: 'raised-f', min: [-5.5, 0, -78], max: [-1.5, 1.8, -74], material: 'steelPlate' },
    { name: 'crate-g', min: [1.5, 0, -84], max: [4.5, 1.4, -82], material: 'woodPlank' },
    { name: 'sandbag-h', min: [-5, 0, -102], max: [0, 1.0, -101], material: 'sandbag' },
    { name: 'raised-i', min: [1, 0, -112], max: [5, 2.0, -108], material: 'steelPlate' },
    { name: 'tower-turret', min: [3.5, 0, -73.5], max: [5.5, 2.4, -71.5], material: 'steelPlate' },
    { name: 'tower-sniper', min: [-5.5, 0, -109], max: [-3.5, 3.6, -107], material: 'steelPlate' },
    { name: 'tower-guard-l', min: [-9.5, 0, -148.5], max: [-6.5, 3.5, -145.5], material: 'steelPlate' },
    { name: 'tower-guard-r', min: [6.5, 0, -148.5], max: [9.5, 3.5, -145.5], material: 'steelPlate' },
    // Stepping stones across the first two gaps
    { name: 'stone-1a', min: [-4.5, -1.2, -24.9], max: [-1.5, 0, -23.4], material: 'bridgeDeck' },
    { name: 'stone-1b', min: [1.5, -1.2, -25.2], max: [4.5, 0, -23.7], material: 'bridgeDeck' },
    { name: 'stone-2a', min: [-4.5, -1.2, -55.2], max: [-1.5, 0, -53.7], material: 'bridgeDeck' },
    { name: 'stone-2b', min: [1.5, -1.2, -54.9], max: [4.5, 0, -53.4], material: 'bridgeDeck' },
    // Windshield-style cover barriers
    { name: 'shield-a', min: [2, 0, -19.2], max: [5.5, 1.5, -18.8], material: 'steelPlate' },
    { name: 'shield-b', min: [-5.5, 0, -47], max: [-2, 1.5, -46.6], material: 'steelPlate' },
    { name: 'shield-c', min: [-4, 0, -86.4], max: [0, 1.5, -86], material: 'steelPlate' },
    { name: 'shield-d', min: [0, 0, -120], max: [4, 1.5, -119.6], material: 'steelPlate' },
    // Mid-span gunship pad (raised)
    { name: 'pad-mid', min: [-1.5, 0, -70], max: [1.5, 0.5, -67.5], material: 'steelPlate' },
    { name: 'pylon-l0', min: [-10, -70, -7], max: [-8, 16, -5], material: 'steelPlate', solid: false },
    { name: 'pylon-r0', min: [8, -70, -7], max: [10, 16, -5], material: 'steelPlate', solid: false },
    { name: 'cable-0', min: [-10, 13.5, -6.2], max: [10, 13.8, -5.8], material: 'gunmetal', solid: false },
    { name: 'pylon-l1', min: [-10, -70, -49], max: [-8, 16, -47], material: 'steelPlate', solid: false },
    { name: 'pylon-r1', min: [8, -70, -49], max: [10, 16, -47], material: 'steelPlate', solid: false },
    { name: 'cable-1', min: [-10, 13.5, -48.2], max: [10, 13.8, -47.8], material: 'gunmetal', solid: false },
    { name: 'pylon-l2', min: [-10, -70, -93], max: [-8, 16, -91], material: 'steelPlate', solid: false },
    { name: 'pylon-r2', min: [8, -70, -93], max: [10, 16, -91], material: 'steelPlate', solid: false },
    { name: 'cable-2', min: [-10, 13.5, -92.2], max: [10, 13.8, -91.8], material: 'gunmetal', solid: false },
    { name: 'pylon-l3', min: [-10, -70, -139], max: [-8, 16, -137], material: 'steelPlate', solid: false },
  ],

  props: [
    { type: 'beacon', at: [-6.2, 1.1, -21.5] },
    { type: 'beacon', at: [6.2, 1.1, -21.5] },
    { type: 'beacon', at: [-6.2, 1.1, -51.5] },
    { type: 'beacon', at: [6.2, 1.1, -51.5] },
    { type: 'beacon', at: [-6.2, 1.1, -89.5] },
    { type: 'beacon', at: [6.2, 1.1, -89.5] },
    { type: 'beacon', at: [-12.5, 1.1, -127] },
    { type: 'beacon', at: [12.5, 1.1, -127] },
    { type: 'steamPipe', at: [-5.5, 0, -30], height: 3.5 },
    { type: 'steamPipe', at: [5.5, 0, -98], height: 3.5 },
    { type: 'lamp', at: [-5.7, 0, -6], height: 3.4 },
    { type: 'lamp', at: [5.7, 0, -6], height: 3.4 },
    { type: 'lamp', at: [-5.7, 0, -40], height: 3.4 },
    { type: 'lamp', at: [5.7, 0, -40], height: 3.4 },
    { type: 'lamp', at: [-5.7, 0, -72], height: 3.4 },
    { type: 'lamp', at: [5.7, 0, -72], height: 3.4 },
    { type: 'lamp', at: [-5.7, 0, -108], height: 3.4 },
    { type: 'lamp', at: [5.7, 0, -108], height: 3.4 },
    { type: 'debris', at: [-18, 2, -140], scale: 1.2 },
    { type: 'debris', at: [19, -3, -146], scale: 1.6 },
    { type: 'debris', at: [-22, 6, -156], scale: 1.0 },
    { type: 'debris', at: [21, 4, -162], scale: 1.3 },
    { type: 'debris', at: [-16, -4, -166], scale: 0.9 },
    { type: 'debris', at: [17, 8, -132], scale: 0.8 },
    { type: 'debris', at: [-20, -2, -128], scale: 1.1 },
    { type: 'debris', at: [24, 0, -100], scale: 1.8 },
    { type: 'debris', at: [-25, 3, -60], scale: 1.5 },
    { type: 'debris', at: [26, -5, -30], scale: 2.0 },
    { type: 'debris', at: [-24, -2, -10], scale: 1.4 },
  ],

  triggers: [
    // Launch deck: two drones greet the player
    {
      id: 'drone-welcome',
      min: [-8, 0, -4],
      max: [8, 10, -2],
      spawns: [
        { type: 'drone', at: [-4, 8, -22] },
        { type: 'drone', at: [4, 8, -26] },
      ],
    },
    { id: 'cp-1', min: [-8, 0, -30], max: [8, 10, -28], checkpoint: [0, 0, -29] },
    // Cover deck: runners and drones
    {
      id: 'cover-wave',
      min: [-8, 0, -32],
      max: [8, 10, -30],
      spawns: [
        { type: 'runner', at: [-3, 0, -50] },
        { type: 'runner', at: [3, 0, -50] },
        { type: 'drone', at: [0, 8, -46] },
        { type: 'drone', at: [-5, 9, -54] },
      ],
    },
    { id: 'cp-2', min: [-8, 0, -58], max: [8, 10, -56], checkpoint: [0, 0, -58] },
    // Gunship span
    {
      id: 'gunship-span',
      min: [-8, 0, -60],
      max: [8, 10, -58],
      spawns: [
        { type: 'gunship', at: [0, 9, -86] },
        { type: 'drone', at: [-5, 8, -80] },
        { type: 'drone', at: [5, 8, -84] },
      ],
    },
    { id: 'cp-3', min: [-8, 0, -96], max: [8, 10, -94], checkpoint: [0, 0, -96] },
    // Approach: runners plus a second gunship
    {
      id: 'approach-wave',
      min: [-8, 0, -98],
      max: [8, 10, -96],
      spawns: [
        { type: 'runner', at: [-4, 0, -118] },
        { type: 'runner', at: [4, 0, -120] },
        { type: 'gunship', at: [0, 9, -120] },
        { type: 'drone', at: [0, 8, -110] },
      ],
    },
    { id: 'cp-4', min: [-8, 0, -124], max: [8, 10, -122], checkpoint: [0, 0, -123] },
    // Entering the arena wakes the carrier
    {
      id: 'carrier-arena',
      min: [-12, 0, -134],
      max: [12, 10, -130],
      spawns: [{ type: 'skyboss', at: [0, 5, -150] }],
    },
  ],

  staticEnemies: [
    { type: 'turret', at: [4.5, 2.4, -72.5], yaw: 0 },
    { type: 'sniper', at: [-4.5, 3.6, -108], yaw: 0 },
  ],

  powerUps: [
    { type: 'upgrade', at: [-2, 2.8, -22] },
    { type: 'upgrade', at: [3, 3.0, -50] },
    { type: 'shield', at: [0, 2.8, -64] },
    { type: 'upgrade', at: [0, 3.2, -92] },
    { type: 'life', at: [0, 3.0, -121] },
    // Health packs: walk over to restore 20 HP
    { type: 'health', at: [3, 0.9, -28] },
    { type: 'health', at: [-3, 0.9, -58] },
    { type: 'health', at: [3, 0.9, -96] },
    { type: 'health', at: [-3, 0.9, -122] },
    { type: 'shield', at: [0, 2.8, -128] },
  ],

  hazards: [
    { at: [3.5, 0, -62], radius: 1.3, damage: 10, period: 3.4, burst: 1, warn: 0.8 },
    { at: [-3, 0, -100], radius: 1.3, damage: 10, period: 3.4, burst: 1, warn: 0.8, offset: 1.7 },
  ],

  killVolumes: [],
};
