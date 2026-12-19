/**
 * Settings.ts — user preferences and best scores, persisted in localStorage.
 * Any module can call Settings.subscribe() to react to changes live.
 */
export type Quality = 'low' | 'high';
export type DifficultyId = 'easy' | 'normal' | 'hard';
export type WeaponPref = 'pistol' | 'bow' | 'crossbow';
export type AimAssistLevel = 'off' | 'low' | 'normal' | 'high';

interface Prefs {
  quality: Quality;
  volume: number;
  mouseSens: number;
  touchSens: number;
  fireDragSens: number;
  invertY: boolean;
  aimAssist: AimAssistLevel;
  fov: number;
  shake: number;
  touchScale: number;
  touchOpacity: number;
  leftHanded: boolean;
  difficulty: DifficultyId;
  showFps: boolean;
  weapon: WeaponPref;
}

interface Stored extends Prefs {
  best: Record<string, number>;
}

export type PrefKey = keyof Prefs;

const KEY = 'xeno-strike.settings.v1';
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const defaultPrefs: Prefs = {
  quality: coarse ? 'low' : 'high',
  volume: 1,
  mouseSens: 1,
  touchSens: 1,
  fireDragSens: 1,
  invertY: false,
  aimAssist: 'normal',
  fov: 60,
  shake: 1,
  touchScale: 1,
  touchOpacity: 1,
  leftHanded: false,
  difficulty: 'normal',
  showFps: true,
  weapon: 'pistol',
};

function load(): Stored {
  const base: Stored = { ...defaultPrefs, best: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Stored> & { sensitivity?: number };
      // Migrate the old single sensitivity slider.
      if (parsed.sensitivity !== undefined && parsed.mouseSens === undefined) parsed.mouseSens = parsed.sensitivity;
      return { ...base, ...parsed };
    }
  } catch {
    /* storage unavailable */
  }
  return base;
}

const data = load();
const listeners = new Set<(key: PrefKey) => void>();

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

export const Settings = {
  get<K extends PrefKey>(key: K): Prefs[K] {
    return data[key];
  },
  set<K extends PrefKey>(key: K, value: Prefs[K]): void {
    (data as Prefs)[key] = value;
    save();
    for (const fn of listeners) fn(key);
  },
  /** Restore every preference (but not best scores) to its default. */
  reset(): void {
    for (const k of Object.keys(defaultPrefs) as PrefKey[]) {
      (data as unknown as Record<string, unknown>)[k] = defaultPrefs[k];
      for (const fn of listeners) fn(k);
    }
    save();
  },
  subscribe(fn: (key: PrefKey) => void): void {
    listeners.add(fn);
  },

  get quality(): Quality { return data.quality; },
  set quality(v: Quality) { Settings.set('quality', v); },
  get volume(): number { return data.volume; },
  set volume(v: number) { Settings.set('volume', v); },
  get difficulty(): DifficultyId { return data.difficulty; },
  set difficulty(v: DifficultyId) { Settings.set('difficulty', v); },
  get showFps(): boolean { return data.showFps; },
  set showFps(v: boolean) { Settings.set('showFps', v); },
  get weapon(): WeaponPref { return data.weapon; },
  get invertY(): boolean { return data.invertY; },
  get mouseSens(): number { return data.mouseSens; },
  get touchSens(): number { return data.touchSens; },
  get fireDragSens(): number { return data.fireDragSens; },
  get aimAssist(): AimAssistLevel { return data.aimAssist; },
  get fov(): number { return data.fov; },
  get shake(): number { return data.shake; },

  best(d: DifficultyId): number {
    return data.best[d] ?? 0;
  },
  submitScore(d: DifficultyId, score: number): boolean {
    if (score <= (data.best[d] ?? 0)) return false;
    data.best[d] = score;
    save();
    return true;
  },
};
