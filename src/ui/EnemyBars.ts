/**
 * EnemyBars.ts — small floating health bars over damaged enemies (pooled DOM).
 * A bar fades in when an enemy is hit, stays a few seconds, and hides off-screen.
 */
import type { Enemy3D } from '../entities/Enemy3D';

const MAX_BARS = 12;
const SHOW_SECONDS = 3;

interface Bar {
  root: HTMLElement;
  fill: HTMLElement;
  enemy: Enemy3D | null;
}

export class EnemyBars {
  private readonly bars: Bar[] = [];

  constructor(host: HTMLElement) {
    for (let i = 0; i < MAX_BARS; i++) {
      const root = document.createElement('div');
      root.className = 'ebar';
      const fill = document.createElement('i');
      root.appendChild(fill);
      host.appendChild(root);
      this.bars.push({ root, fill, enemy: null });
    }
  }

  /**
   * @param enemies live enemies
   * @param now game clock (s)
   * @param project world → screen px, or null when behind the camera
   * @param top world point just above an enemy
   */
  update(
    enemies: readonly Enemy3D[],
    now: number,
    project: (e: Enemy3D) => { x: number; y: number } | null,
  ): void {
    let used = 0;
    for (const e of enemies) {
      if (used >= MAX_BARS) break;
      if (!e.alive || e.isBoss || !e.maxHp || now - e.lastHitAt > SHOW_SECONDS) continue;
      const s = project(e);
      if (!s) continue;
      const bar = this.bars[used++];
      bar.enemy = e;
      const frac = Math.max(0, Math.min(1, e.hitPoints / e.maxHp));
      const fade = Math.min(1, (SHOW_SECONDS - (now - e.lastHitAt)) * 2);
      const r = bar.root;
      r.style.display = 'block';
      r.style.opacity = String(fade);
      r.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
      r.classList.toggle('armored', !e.vulnerable);
      bar.fill.style.width = `${frac * 100}%`;
      bar.fill.style.background = frac > 0.5 ? '#46e06a' : frac > 0.25 ? '#ffd23f' : '#ff4040';
    }
    for (let i = used; i < MAX_BARS; i++) {
      if (this.bars[i].enemy) {
        this.bars[i].enemy = null;
        this.bars[i].root.style.display = 'none';
      }
    }
  }

  clear(): void {
    for (const b of this.bars) {
      b.enemy = null;
      b.root.style.display = 'none';
    }
  }
}
