/**
 * Settings.ts — user preferences and best scores, persisted in localStorage.
 */
export type Quality = 'low' | 'high';
export type DifficultyId = 'easy' | 'normal' | 'hard';

interface Stored {
  quality: Quality;
  volume: number;
  sensitivity: number;
  difficulty: DifficultyId;
  showFps: boolean;
  best: Record<string, number>;
}

const KEY = 'xeno-strike.settings.v1';
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const defaults: Stored = {
  quality: coarse ? 'low' : 'high',
  volume: 1,
  sensitivity: 1,
  difficulty: 'normal',
  showFps: true,
  best: {},
};

function load(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<Stored>) };
  } catch {
    /* storage unavailable */
  }
  return { ...defaults };
}

const data = load();

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}

export const Settings = {
  get quality(): Quality { return data.quality; },
  set quality(v: Quality) { data.quality = v; save(); },
  get volume(): number { return data.volume; },
  set volume(v: number) { data.volume = v; save(); },
  get sensitivity(): number { return data.sensitivity; },
  set sensitivity(v: number) { data.sensitivity = v; save(); },
  get difficulty(): DifficultyId { return data.difficulty; },
  set difficulty(v: DifficultyId) { data.difficulty = v; save(); },
  get showFps(): boolean { return data.showFps; },
  set showFps(v: boolean) { data.showFps = v; save(); },
  best(d: DifficultyId): number { return data.best[d] ?? 0; },
  submitScore(d: DifficultyId, score: number): boolean {
    if (score <= (data.best[d] ?? 0)) return false;
    data.best[d] = score;
    save();
    return true;
  },
};
