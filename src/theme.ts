/**
 * theme.ts — ALL visual styling lives here: resolution, CRT overlay,
 * biome fog/lighting, palette, and procedural pixel textures.
 *
 * Swap any value here to change the look without touching gameplay code.
 */
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */
export const RENDER = {
  antialias: true,
  flatShading: false,
  /** Textures are painted at pixelTextureSize then smoothed up to this size. */
  textureOutputSize: 256,
  /** Resolution of each procedural texture (pixels per side). */
  pixelTextureSize: 64,
  /** Pool size of point lights (muzzle flashes / explosions). Fixed to avoid shader recompiles. */
  maxPointLights: 4,
} as const;

/* ------------------------------------------------------------------ */
/* Retro CRT overlay (toggle with V or in the Pause Menu)              */
/* ------------------------------------------------------------------ */
export const CRT = {
  enabled: false,
  /** 0..1 darkness of each scanline. */
  scanlineOpacity: 0.22,
  /** 0..1 darkening of the screen edges. */
  vignetteStrength: 0.55,
  /** 0..1 rounding/bulge simulation of the glass. */
  curvatureAmount: 0.35,
  /** 0..1 strength of the RGB phosphor subpixel tint. */
  rgbMaskOpacity: 0.12,
} as const;

/* ------------------------------------------------------------------ */
/* Biome presets: fog + lighting. Zones in the level pick one.         */
/* ------------------------------------------------------------------ */
export interface ZoneTheme {
  background: number;
  skyTop: number;
  skyHorizon: number;
  hemiGround: number;
  fogColor: number;
  fogDensity: number;
  ambient: { color: number; intensity: number };
  sun: { color: number; intensity: number; position: [number, number, number] };
  /** Colour grade applied on High quality: saturation, contrast, tint (multiplier). */
  grade: { sat: number; contrast: number; tint: [number, number, number]; vignette: number };
}

export type ZoneThemeId = 'jungle' | 'base' | 'sky';

export const ZONE_THEMES: Record<ZoneThemeId, ZoneTheme> = {
  jungle: {
    background: 0x7fb59c,
    skyTop: 0x3f86d6,
    skyHorizon: 0xcfe9d8,
    hemiGround: 0x3a5a2c,
    fogColor: 0x9dcbae,
    fogDensity: 0.012,
    ambient: { color: 0xbfd9c0, intensity: 0.85 },
    sun: { color: 0xffe8b0, intensity: 1.5, position: [-30, 60, 20] },
    grade: { sat: 1.18, contrast: 1.06, tint: [1.02, 1.04, 0.98], vignette: 0.28 },
  },
  base: {
    background: 0x3b4350,
    skyTop: 0x1d2433,
    skyHorizon: 0x7a6a66,
    hemiGround: 0x2a2f38,
    fogColor: 0x5a6578,
    fogDensity: 0.014,
    ambient: { color: 0xb4c0d4, intensity: 1.05 },
    sun: { color: 0xffb07a, intensity: 1.45, position: [30, 40, -20] },
    grade: { sat: 1.1, contrast: 1.1, tint: [0.98, 1.0, 1.06], vignette: 0.38 },
  },
  sky: {
    background: 0xf3b27a,
    skyTop: 0x2b3a8c,
    skyHorizon: 0xffb877,
    hemiGround: 0x6a5a7a,
    fogColor: 0xe7a77f,
    fogDensity: 0.006,
    ambient: { color: 0xffd9b8, intensity: 0.7 },
    sun: { color: 0xffc27a, intensity: 1.9, position: [-40, 30, -60] },
    grade: { sat: 1.22, contrast: 1.08, tint: [1.06, 1.0, 0.94], vignette: 0.3 },
  },
};

/* ------------------------------------------------------------------ */
/* Color palette (every hex used by entities/level lives here)         */
/* ------------------------------------------------------------------ */
export const PALETTE = {
  // Player
  playerVest: 0x2f5ea8,
  playerVestOlive: 0x5a6b2c,
  playerSkin: 0xe0b08c,
  playerHeadband: 0xd62828,
  playerPants: 0x4a4f36,
  playerBoots: 0x2a2420,
  // Rifle / weapons
  gunmetal: 0x5f6670,
  gunStock: 0x5c3b22,
  spreadCannon: 0xd9822b,
  spreadTip: 0xffb347,
  // Runner trooper
  runnerUniform: 0xc62828,
  runnerPants: 0x7f1d1d,
  runnerHelmet: 0x3a1111,
  // Turret
  turretBody: 0x4a5058,
  turretArmor: 0x8e96a0,
  turretCore: 0x66ff88,
  // Projectiles
  playerTracer: 0xffe14d,
  cyanTracer: 0x3ff3ff,
  spreadOrb: 0xff7a1f,
  laserCore: 0xffffff,
  laserBeam: 0xff3cf0,
  laserGlow: 0x3ad8ff,
  machineCapsule: 0xffd23f,
  spreadCapsule: 0xff7a1f,
  laserCapsule: 0xff3cf0,
  bossShield: 0x3ff3ff,
  bossCore: 0xff3cf0,
  sniperCloth: 0x4d5a35,
  sniperSight: 0xff1a1a,
  enemyShot: 0xff3d1f,
  enemyShotCore: 0xffd29a,
  // FX
  spark: 0xffe066,
  explosion: [0xff6a1a, 0xffb020, 0xff3b1a, 0x2a2a2a, 0xffe9a0] as readonly number[],
  muzzleFlash: 0xffe680,
  steam: 0xdfe6ea,
  // Level
  beacon: 0xff2b2b,
  hazardYellow: 0xf2c230,
  water: 0x2d6e8e,
} as const;

/* ------------------------------------------------------------------ */
/* Procedural pixel textures                                           */
/* ------------------------------------------------------------------ */
export type PixelTextureKind =
  | 'jungleGrass'
  | 'mossStone'
  | 'steelPlate'
  | 'rustSteel'
  | 'hazardStripe'
  | 'camo'
  | 'woodPlank'
  | 'sandbag'
  | 'bark'
  | 'leaf'
  | 'sand'
  | 'concrete'
  | 'ventGlow'
  | 'alienFlesh'
  | 'water'
  | 'flat';

interface MaterialRecipe {
  color?: number;
  texture?: PixelTextureKind;
  repeat?: [number, number];
  emissive?: number;
  emissiveIntensity?: number;
  opacity?: number;
  transparent?: boolean;
  /** Additive blend, for glowing projectiles and FX. */
  additive?: boolean;
  doubleSided?: boolean;
  rough?: number;
  metal?: number;
}

/**
 * Named material recipes. Gameplay code refers to these keys only.
 * Add a new entry here to make a new surface.
 */
export const MATERIALS = {
  jungleGround: { texture: 'jungleGrass', repeat: [8, 8] },
  mossStone: { texture: 'mossStone', repeat: [2, 2] },
  steelPlate: { texture: 'steelPlate', repeat: [2, 2], metal: 0.35, rough: 0.55 },
  rustSteel: { texture: 'rustSteel', repeat: [2, 2] },
  hazardStripe: { texture: 'hazardStripe', repeat: [2, 1] },
  camo: { texture: 'camo', repeat: [1, 1] },
  woodPlank: { texture: 'woodPlank', repeat: [1, 1] },
  sandbag: { texture: 'sandbag', repeat: [1, 1] },
  bark: { texture: 'bark', repeat: [1, 2] },
  leaf: { texture: 'leaf', repeat: [1, 1], doubleSided: true },
  sand: { texture: 'sand', repeat: [4, 4] },
  concrete: { texture: 'concrete', repeat: [10, 10] },
  ventGlow: { texture: 'ventGlow', repeat: [1, 1], emissive: 0x33ff66, emissiveIntensity: 0.55 },
  alienFlesh: { texture: 'alienFlesh', repeat: [1, 1], emissive: 0x2a0d3a, emissiveIntensity: 0.35 },
  water: { color: PALETTE.water, opacity: 0.8, transparent: true, texture: 'water', repeat: [6, 6], rough: 0.2, metal: 0.1 },
  // Plain colored surfaces
  playerVest: { color: PALETTE.playerVest },
  playerVestOlive: { color: PALETTE.playerVestOlive },
  playerSkin: { color: PALETTE.playerSkin },
  playerHeadband: { color: PALETTE.playerHeadband },
  playerPants: { color: PALETTE.playerPants },
  playerBoots: { color: PALETTE.playerBoots },
  gunmetal: { color: PALETTE.gunmetal, metal: 0.5, rough: 0.4 },
  gunStock: { color: PALETTE.gunStock },
  spreadCannon: { color: PALETTE.spreadCannon, emissive: PALETTE.spreadTip, emissiveIntensity: 0.5 },
  runnerUniform: { color: PALETTE.runnerUniform },
  runnerPants: { color: PALETTE.runnerPants },
  runnerHelmet: { color: PALETTE.runnerHelmet },
  turretBody: { color: PALETTE.turretBody },
  turretArmor: { color: PALETTE.turretArmor },
  turretCore: { color: PALETTE.turretCore, emissive: PALETTE.turretCore, emissiveIntensity: 0.1 },
  beacon: { color: PALETTE.beacon, emissive: PALETTE.beacon, emissiveIntensity: 0.9 },
  // Glowing projectile/FX materials (additive)
  playerTracer: { color: PALETTE.playerTracer, emissive: PALETTE.playerTracer, emissiveIntensity: 1, additive: true, transparent: true },
  cyanTracer: { color: PALETTE.cyanTracer, emissive: PALETTE.cyanTracer, emissiveIntensity: 1, additive: true, transparent: true },
  spreadOrb: { color: PALETTE.spreadOrb, emissive: PALETTE.spreadOrb, emissiveIntensity: 1, additive: true, transparent: true, opacity: 0.9 },
  enemyShot: { color: PALETTE.enemyShot, emissive: PALETTE.enemyShot, emissiveIntensity: 1, additive: true, transparent: true, opacity: 0.85 },
  enemyShotCore: { color: PALETTE.enemyShotCore, emissive: PALETTE.enemyShotCore, emissiveIntensity: 1.2, additive: true, transparent: true },
  spark: { color: PALETTE.spark, emissive: PALETTE.spark, emissiveIntensity: 1, additive: true, transparent: true },
  muzzleFlash: { color: PALETTE.muzzleFlash, emissive: PALETTE.muzzleFlash, emissiveIntensity: 1, additive: true, transparent: true, doubleSided: true },
  steam: { color: PALETTE.steam, opacity: 0.45, transparent: true },
  laserCore: { color: PALETTE.laserCore, emissive: PALETTE.laserCore, emissiveIntensity: 1.2, additive: true, transparent: true },
  laserGlow: { color: PALETTE.laserGlow, emissive: PALETTE.laserGlow, emissiveIntensity: 1, opacity: 0.45, additive: true, transparent: true, doubleSided: true },
  laserEmitter: { color: PALETTE.laserBeam, emissive: PALETTE.laserBeam, emissiveIntensity: 0.9 },
  machineVent: { color: PALETTE.hazardYellow, emissive: PALETTE.machineCapsule, emissiveIntensity: 0.3 },
  sniperCloth: { color: PALETTE.sniperCloth },
  bossShield: { color: PALETTE.bossShield, emissive: PALETTE.bossShield, emissiveIntensity: 0.8, opacity: 0.35, additive: true, transparent: true, doubleSided: true },
  bossCore: { color: PALETTE.bossCore, emissive: PALETTE.bossCore, emissiveIntensity: 0.6 },
  sniperSight: { color: PALETTE.sniperSight, emissive: PALETTE.sniperSight, emissiveIntensity: 1, opacity: 0.85, additive: true, transparent: true },
  bridgeDeck: { texture: 'concrete', repeat: [4, 12], color: 0xc4cde0, rough: 0.7 },
  healthCase: { color: 0xf4f6f8, rough: 0.5 },
  healthCross: { color: 0x2fd45a, emissive: 0x2fd45a, emissiveIntensity: 1.1 },
  droneBody: { color: 0x6b7480, metal: 0.6, rough: 0.35 },
  droneEye: { color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 1.6 },
  gunshipHull: { color: 0x3f4d63, metal: 0.5, rough: 0.45 },
  gunshipAccent: { color: 0xff7a1f, emissive: 0xff7a1f, emissiveIntensity: 1.2 },
  carrierHull: { color: 0x2d3340, metal: 0.55, rough: 0.5 },
  carrierGlow: { color: 0x3ff3ff, emissive: 0x3ff3ff, emissiveIntensity: 1.4 },
  lampGlow: { color: 0xffe9a8, emissive: 0xffd480, emissiveIntensity: 1.6 },
  grassBlade: { color: 0x6fbf4a, rough: 0.9, doubleSided: true, emissive: 0x2f6a1c, emissiveIntensity: 0.6 },
  debrisStone: { color: 0x59606c, rough: 0.9 },
  bowWood: { color: 0x8a5a2b, rough: 0.7 },
  bowLimb: { color: 0x4a301a, rough: 0.6 },
  stringCord: { color: 0xece4c8 },
  arrowShaft: { color: 0xd2ad74 },
  arrowTip: { color: 0xc4ccd4, metal: 0.8, rough: 0.3 },
  arrowFletch: { color: 0xd23030 },
  crossbowStock: { color: 0x4a3020, rough: 0.7 },
  goldTrim: { color: 0xd9a12b, metal: 0.7, rough: 0.35, emissive: 0xd9a12b, emissiveIntensity: 0.25 },
  fireGlow: { color: 0xff7a1f, emissive: 0xff5a12, emissiveIntensity: 1.5 },
  fireTrail: { color: 0xff9a3a, emissive: 0xff7a1f, emissiveIntensity: 1.2, additive: true, transparent: true, opacity: 0.8 },
  softTrail: { color: 0xfff2c4, emissive: 0xfff2c4, emissiveIntensity: 0.8, additive: true, transparent: true, opacity: 0.35 },
  redGlow: { color: 0xff3a2a, emissive: 0xff2a1a, emissiveIntensity: 1.2 },
} satisfies Record<string, MaterialRecipe>;

export type MaterialKey = keyof typeof MATERIALS;

/** Deterministic PRNG so textures look identical on every reload. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Painter = (ctx: CanvasRenderingContext2D, s: number, r: () => number) => void;

const px = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
};

const noiseFill = (ctx: CanvasRenderingContext2D, s: number, r: () => number, colors: string[]) => {
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      px(ctx, x, y, colors[Math.floor(r() * colors.length)]);
    }
  }
};

const blobs = (ctx: CanvasRenderingContext2D, s: number, r: () => number, colors: string[], count: number, minSize: number, maxSize: number) => {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    const w = minSize + Math.floor(r() * (maxSize - minSize));
    const h = minSize + Math.floor(r() * (maxSize - minSize));
    ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), w, h);
  }
};

const PAINTERS: Record<PixelTextureKind, Painter> = {
  jungleGrass: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#2e6a2b', '#2e6a2b', '#3c8a35', '#245322', '#4f8f3a', '#2e6a2b']);
    blobs(ctx, s, r, ['#5a4a2a'], 3, 1, 3);
  },
  mossStone: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#6e7266', '#7b7f72', '#5a5f55', '#666b60']);
    blobs(ctx, s, r, ['#3d6b35', '#4a7a3e'], 10, 2, 5);
    ctx.fillStyle = '#3a3d36';
    for (let i = 0; i < 4; i++) ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 1, 6 + Math.floor(r() * 6));
  },
  steelPlate: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#7f8a96', '#838e9a', '#7a858f']);
    ctx.fillStyle = '#4b535d';
    for (let i = 0; i < s; i += s / 2) {
      ctx.fillRect(i, 0, 1, s);
      ctx.fillRect(0, i, s, 1);
    }
    ctx.fillStyle = '#c7d0da';
    [[4, 4], [s - 6, 4], [4, s - 6], [s - 6, s - 6]].forEach(([x, y]) => ctx.fillRect(x, y, 2, 2));
  },
  rustSteel: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#6b6f73', '#686c70', '#74787c']);
    blobs(ctx, s, r, ['#8b4a22', '#7a3f1d', '#a25b2b'], 14, 2, 6);
  },
  hazardStripe: (ctx, s) => {
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        px(ctx, x, y, ((x + y) >> 3) & 1 ? '#f2c230' : '#1b1b1b');
      }
    }
  },
  camo: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#3f5a2a']);
    blobs(ctx, s, r, ['#6a6a35', '#7a5a35', '#1f3320', '#4e6b33'], 46, 5, 13);
  },
  woodPlank: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#7a5232', '#835a39', '#704a2c']);
    for (let y = 0; y < s; y += 16) ctx.fillStyle = '#4d321d', ctx.fillRect(0, y, s, 1);
    ctx.fillStyle = '#4d321d';
    for (let x = 0; x < s; x += 32) ctx.fillRect(x, 0, 1, s);
    for (let i = 0; i < 18; i++) ctx.fillStyle = '#5e3d24', ctx.fillRect(Math.floor(r() * s), Math.floor(r() * s), 6 + Math.floor(r() * 8), 1);
  },
  sandbag: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#b9a06a', '#c2a870', '#ad9560']);
    for (let y = 0; y < s; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < s; x += 8) ctx.fillStyle = '#a48c58', ctx.fillRect(x, y, 1, 8);
    ctx.fillStyle = '#8a7548';
    for (let y = 0; y < s; y += 8) ctx.fillRect(0, y, s, 1);
  },
  bark: (ctx, s, r) => {
    for (let x = 0; x < s; x++) {
      const base = ['#4a3520', '#5c4329', '#3a2a18'][Math.floor(r() * 3)];
      for (let y = 0; y < s; y++) px(ctx, x, y, r() < 0.8 ? base : '#2c1f12');
    }
  },
  leaf: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#2f7a3a', '#358a40', '#28693a']);
    ctx.fillStyle = '#5fae55';
    for (let i = 0; i < s; i += 8) for (let k = 0; k < s / 2; k++) px(ctx, (i + k) % s, k * 2, '#5fae55');
  },
  sand: (ctx, s, r) => noiseFill(ctx, s, r, ['#d2b36f', '#c9a862', '#dcc080']),
  concrete: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#8a8d90', '#7d8083', '#9a9da0', '#8a8d90']);
    ctx.fillStyle = '#6e7174';
    for (let i = 0; i < s; i += s / 2) ctx.fillRect(i, 0, 1, s), ctx.fillRect(0, i, s, 1);
  },
  ventGlow: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#1d1f24', '#25282e']);
    for (let y = 4; y < s; y += 12) {
      ctx.fillStyle = '#7dff6a';
      ctx.fillRect(4, y, s - 8, 2);
      ctx.fillStyle = '#ffb13b';
      if (r() < 0.6) ctx.fillRect(4, y + 2, s - 8, 1);
    }
  },
  alienFlesh: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#4b2c5e', '#523266', '#422552']);
    for (let i = 0; i < 9; i++) {
      let x = r() * s;
      let y = r() * s;
      for (let k = 0; k < 18; k++) {
        px(ctx, Math.floor(x) % s, Math.floor(y) % s, '#8be05a');
        x += (r() - 0.5) * 2.4;
        y += (r() - 0.5) * 2.4;
      }
    }
  },
  water: (ctx, s, r) => {
    noiseFill(ctx, s, r, ['#2d6e8e', '#2d6e8e', '#2d6e8e', '#3a7f9e']);
    blobs(ctx, s, r, ['#5aa6c6'], 12, 1, 3);
  },
  flat: (ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
  },
};

const textureCache = new Map<string, THREE.CanvasTexture>();

/**
 * Returns a nearest-neighbour, repeat-wrapped CanvasTexture for a procedural kind.
 * Textures are cached per (kind, repeat) pair.
 */
export function pixelTexture(kind: PixelTextureKind, repeat: [number, number] = [1, 1]): THREE.CanvasTexture {
  const key = `${kind}|${repeat[0]}x${repeat[1]}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = RENDER.pixelTextureSize;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for procedural textures');

  let seed = 2166136261;
  for (const ch of kind) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  PAINTERS[kind](ctx, size, mulberry32(seed >>> 0));

  // Smooth the painted pixels up to a larger canvas so close-ups stay soft, not blocky.
  const out = document.createElement('canvas');
  out.width = RENDER.textureOutputSize;
  out.height = RENDER.textureOutputSize;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('2D canvas unavailable for procedural textures');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(canvas, 0, 0, out.width, out.height);

  const tex = new THREE.CanvasTexture(out);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

const sharedMaterials = new Map<MaterialKey, THREE.MeshStandardMaterial>();

/** Builds a fresh material from a recipe. Use for things that need per-instance changes (hit flash). */
export function createMaterial(key: MaterialKey): THREE.MeshStandardMaterial {
  const recipe: MaterialRecipe = MATERIALS[key];
  const mat = new THREE.MeshStandardMaterial({
    color: recipe.color ?? 0xffffff,
    roughness: recipe.rough ?? 0.82,
    metalness: recipe.metal ?? 0.05,
    flatShading: RENDER.flatShading,
    transparent: recipe.transparent ?? false,
    opacity: recipe.opacity ?? 1,
    side: recipe.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: !recipe.additive,
    blending: recipe.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  if (recipe.texture) {
    mat.map = pixelTexture(recipe.texture, recipe.repeat ?? [1, 1]);
  }
  if (recipe.emissive !== undefined) {
    mat.emissive.setHex(recipe.emissive);
    mat.emissiveIntensity = recipe.emissiveIntensity ?? 1;
  }
  return mat;
}

/** Shared (cached) material. Do NOT mutate it; use createMaterial for per-instance changes. */
export function material(key: MaterialKey): THREE.MeshStandardMaterial {
  let mat = sharedMaterials.get(key);
  if (!mat) {
    mat = createMaterial(key);
    sharedMaterials.set(key, mat);
  }
  return mat;
}
