/**
 * Sfx.ts — procedural retro sound effects synthesized with the Web Audio API.
 * No audio files. The AudioContext is created lazily on the first user gesture,
 * as browsers require.
 */
import { AUDIO } from '../config';
import { Settings } from '../engine/Settings';

export type SfxName =
  | 'shotRifle'
  | 'shotSpread'
  | 'enemyShot'
  | 'impactMetal'
  | 'impactFlesh'
  | 'explode'
  | 'jump'
  | 'roll'
  | 'hurt'
  | 'turretOpen'
  | 'pickup'
  | 'checkpoint'
  | 'gameOver'
  | 'uiSelect';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  /** Call from a user gesture (click/key). Safe to call repeatedly. */
  unlock(): void {
    if (!AUDIO.enabled) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = AUDIO.masterVolume * Settings.volume;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise(this.ctx, 1.0);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolume(v: number): void {
    if (this.master) this.master.gain.value = AUDIO.masterVolume * v;
  }

  private makeNoise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Pitch-swept square/saw/triangle blip. */
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Filtered white-noise burst with a sweeping low-pass. */
  private burst(dur: number, vol: number, fromHz: number, toHz: number, delay = 0): void {
    if (!this.ctx || !this.master || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(fromHz, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  play(name: SfxName): void {
    if (!this.ctx) return;
    switch (name) {
      case 'shotRifle':
        this.tone('square', 900, 180, 0.09, 0.12);
        this.burst(0.06, 0.18, 4000, 400);
        break;
      case 'shotSpread':
        this.tone('sawtooth', 320, 90, 0.22, 0.16);
        this.burst(0.18, 0.28, 2500, 200);
        break;
      case 'enemyShot':
        this.tone('triangle', 700, 260, 0.14, 0.1);
        break;
      case 'impactMetal':
        this.tone('square', 1800, 600, 0.07, 0.08);
        this.burst(0.05, 0.12, 6000, 1200);
        break;
      case 'impactFlesh':
        this.tone('triangle', 260, 80, 0.12, 0.14);
        break;
      case 'explode':
        this.burst(0.6, 0.45, 1200, 60);
        this.tone('sine', 120, 30, 0.5, 0.3);
        break;
      case 'jump':
        this.tone('square', 260, 620, 0.12, 0.08);
        break;
      case 'roll':
        this.burst(0.2, 0.08, 900, 200);
        break;
      case 'hurt':
        this.tone('sawtooth', 500, 60, 0.4, 0.2);
        break;
      case 'turretOpen':
        this.tone('square', 220, 440, 0.25, 0.07);
        this.tone('square', 330, 660, 0.25, 0.05, 0.12);
        break;
      case 'pickup':
        this.tone('square', 660, 1320, 0.1, 0.1);
        this.tone('square', 990, 1980, 0.1, 0.1, 0.08);
        break;
      case 'checkpoint':
        this.tone('triangle', 523, 1046, 0.18, 0.12);
        break;
      case 'gameOver':
        this.tone('sawtooth', 392, 65, 1.2, 0.2);
        break;
      case 'uiSelect':
        this.tone('square', 880, 880, 0.04, 0.06);
        break;
    }
  }
}
