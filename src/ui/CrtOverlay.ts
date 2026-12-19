/**
 * CrtOverlay.ts — toggleable CSS CRT filter layered above the game viewport.
 * Pure CSS, pointer-events: none, so it never blocks Pointer Lock or clicks.
 * Tuning values come from src/theme.ts (CRT).
 */
import { CRT } from '../theme';

export class CrtOverlay {
  private readonly el: HTMLElement;
  private on: boolean;

  constructor() {
    const el = document.getElementById('crt');
    if (!el) throw new Error('Missing #crt overlay in index.html');
    this.el = el;
    const root = document.documentElement.style;
    root.setProperty('--crt-scan', String(CRT.scanlineOpacity));
    root.setProperty('--crt-vignette', String(CRT.vignetteStrength));
    root.setProperty('--crt-curve', String(CRT.curvatureAmount));
    root.setProperty('--crt-rgb', String(CRT.rgbMaskOpacity));
    this.on = CRT.enabled;
    this.apply();
  }

  get enabled(): boolean {
    return this.on;
  }

  set(enabled: boolean): void {
    this.on = enabled;
    this.apply();
  }

  toggle(): boolean {
    this.set(!this.on);
    return this.on;
  }

  private apply(): void {
    this.el.classList.toggle('on', this.on);
  }
}
