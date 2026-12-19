/**
 * Hud.ts — arcade HUD and menus as plain DOM. It never touches the 3D render loop;
 * Game pushes values in and receives callbacks out.
 */
import { Settings, type DifficultyId, type Quality } from '../engine/Settings';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing HUD element #${id} in index.html`);
  return el as T;
}

export class Hud {
  private readonly lives = byId<HTMLElement>('hud-lives');
  private readonly score = byId<HTMLElement>('hud-score');
  private readonly combo = byId<HTMLElement>('hud-combo');
  private readonly shield = byId<HTMLElement>('hud-shield');
  private readonly rollFill = byId<HTMLElement>('hud-roll-fill');
  private readonly weaponName = byId<HTMLElement>('hud-weapon-name');
  private readonly weaponBadge = byId<HTMLElement>('hud-weapon-badge');
  private readonly zoneBanner = byId<HTMLElement>('zone-banner');
  private readonly bossBar = byId<HTMLElement>('boss-bar');
  private readonly bossLabel = byId<HTMLElement>('boss-label');
  private readonly bossFill = byId<HTMLElement>('boss-fill');
  private readonly damageFlash = byId<HTMLElement>('damage-flash');
  private readonly damageDir = byId<HTMLElement>('dmg-dir');
  private readonly hitMarker = byId<HTMLElement>('hitmarker');
  private readonly lockBracket = byId<HTMLElement>('lock-bracket');
  private readonly popups = byId<HTMLElement>('popups');
  private readonly title = byId<HTMLElement>('title');
  private readonly bestScore = byId<HTMLElement>('best-score');
  private readonly pause = byId<HTMLElement>('pause');
  private readonly gameOver = byId<HTMLElement>('gameover');
  private readonly gameOverScore = byId<HTMLElement>('gameover-score');
  private readonly stageClear = byId<HTMLElement>('stageclear');
  private readonly stageClearTitle = byId<HTMLElement>('stageclear-title');
  private readonly stageClearScore = byId<HTMLElement>('stageclear-score');
  private readonly stageClearBest = byId<HTMLElement>('stageclear-best');
  private readonly stageClearBtn = byId<HTMLElement>('btn-restart-clear');
  private readonly intro = byId<HTMLElement>('stage-intro');
  private readonly introTitle = byId<HTMLElement>('stage-intro-title');
  private readonly introSub = byId<HTMLElement>('stage-intro-sub');
  private readonly progress = byId<HTMLElement>('progress');
  private readonly progressPlayer = byId<HTMLElement>('progress-player');
  private readonly debugPanel = byId<HTMLElement>('debug-panel');
  private readonly toggleCrt = byId<HTMLInputElement>('toggle-crt');
  private readonly toggleDebug = byId<HTMLInputElement>('toggle-debug');
  private readonly fpsEl = byId<HTMLElement>('fps');
  private readonly toggleFps = byId<HTMLInputElement>('toggle-fps');
  private readonly fsButtons = [byId<HTMLElement>('btn-fullscreen'), byId<HTMLElement>('btn-fullscreen-pause')];
  private zoneTimer = 0;
  private introTimer = 0;
  private dirTimer = 0;
  private hitTimer = 0;

  onResume: (() => void) | null = null;
  onRestart: (() => void) | null = null;
  /** Stage-clear button: next stage on stage 1, restart after the final stage. */
  onClearButton: (() => void) | null = null;
  onTitleClick: (() => void) | null = null;
  onCrtToggle: (() => void) | null = null;
  onDebugToggle: (() => void) | null = null;
  onFullscreen: (() => void) | null = null;
  onDifficulty: ((d: DifficultyId) => void) | null = null;
  onQuality: ((q: Quality) => void) | null = null;
  onVolume: ((v: number) => void) | null = null;

  constructor() {
    byId<HTMLElement>('btn-resume').addEventListener('click', () => this.onResume?.());
    byId<HTMLElement>('btn-restart-pause').addEventListener('click', () => this.onRestart?.());
    byId<HTMLElement>('btn-restart-over').addEventListener('click', () => this.onRestart?.());
    this.stageClearBtn.addEventListener('click', () => this.onClearButton?.());
    this.toggleCrt.addEventListener('change', () => this.onCrtToggle?.());
    this.toggleDebug.addEventListener('change', () => this.onDebugToggle?.());

    // Clicking the title starts the game, except on the difficulty buttons.
    this.title.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.diff-btn')) return;
      this.onTitleClick?.();
    });
    const diffButtons = Array.from(document.querySelectorAll<HTMLElement>('.diff-btn'));
    const syncDiff = () => {
      for (const b of diffButtons) b.classList.toggle('on', b.dataset.diff === Settings.difficulty);
      this.bestScore.textContent = String(Settings.best(Settings.difficulty)).padStart(6, '0');
    };
    for (const b of diffButtons) {
      b.addEventListener('click', () => {
        Settings.difficulty = b.dataset.diff as DifficultyId;
        syncDiff();
        this.onDifficulty?.(Settings.difficulty);
      });
    }
    syncDiff();

    this.toggleFps.checked = Settings.showFps;
    this.fpsEl.classList.toggle('hidden', !Settings.showFps);
    this.toggleFps.addEventListener('change', () => {
      Settings.showFps = this.toggleFps.checked;
      this.fpsEl.classList.toggle('hidden', !Settings.showFps);
    });

    for (const b of this.fsButtons) b.addEventListener('click', () => this.onFullscreen?.());
    const fsOk = !!document.documentElement.requestFullscreen;
    for (const b of this.fsButtons) b.classList.toggle('hidden', !fsOk);

    const vol = byId<HTMLInputElement>('set-volume');
    vol.value = String(Settings.volume);
    vol.addEventListener('input', () => {
      Settings.volume = Number(vol.value);
      this.onVolume?.(Settings.volume);
    });
    const sens = byId<HTMLInputElement>('set-sens');
    sens.value = String(Settings.sensitivity);
    sens.addEventListener('input', () => {
      Settings.sensitivity = Number(sens.value);
    });
    const q = byId<HTMLSelectElement>('set-quality');
    q.value = Settings.quality;
    q.addEventListener('change', () => {
      Settings.quality = q.value as Quality;
      this.onQuality?.(Settings.quality);
    });
  }

  setFps(fps: number): void {
    this.fpsEl.textContent = `${fps} FPS`;
    this.fpsEl.classList.toggle('warn', fps < 45);
  }

  refreshBest(): void {
    this.bestScore.textContent = String(Settings.best(Settings.difficulty)).padStart(6, '0');
  }

  setLives(n: number): void {
    this.lives.textContent = n > 0 ? '◆'.repeat(n) : '—';
  }

  setScore(n: number): void {
    this.score.textContent = String(n).padStart(6, '0');
  }

  /** Combo multiplier; hidden at x1. */
  setCombo(mult: number, fraction: number): void {
    this.combo.classList.toggle('on', mult > 1);
    this.combo.textContent = `COMBO x${mult}`;
    this.combo.style.setProperty('--combo-fill', `${Math.max(0, Math.min(1, fraction)) * 100}%`);
  }

  setShield(on: boolean): void {
    this.shield.classList.toggle('on', on);
  }

  /** Roll readiness 0..1. */
  setRoll(fraction: number): void {
    this.rollFill.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
  }

  setWeapon(label: string, badge: string): void {
    this.weaponName.textContent = label;
    this.weaponBadge.textContent = badge;
  }

  showTitle(visible: boolean): void {
    this.title.classList.toggle('hidden', !visible);
    if (visible) this.refreshBest();
  }

  setPause(visible: boolean): void {
    this.pause.classList.toggle('hidden', !visible);
  }

  setGameOver(visible: boolean, score = 0): void {
    this.gameOver.classList.toggle('hidden', !visible);
    this.gameOverScore.textContent = String(score).padStart(6, '0');
  }

  /** Results card. `final` = last stage cleared (button restarts instead of continuing). */
  setStageClear(visible: boolean, score = 0, opts?: { title: string; button: string; best: number; newBest: boolean }): void {
    this.stageClear.classList.toggle('hidden', !visible);
    this.stageClearScore.textContent = String(score).padStart(6, '0');
    if (opts) {
      this.stageClearTitle.textContent = opts.title;
      this.stageClearBtn.textContent = opts.button;
      this.stageClearBest.textContent = `${opts.newBest ? 'NEW BEST ' : 'BEST '}${String(opts.best).padStart(6, '0')}`;
    }
  }

  /** Big stage title card, auto-hidden. */
  showStageIntro(title: string, sub: string, seconds = 2.6): void {
    this.introTitle.textContent = title;
    this.introSub.textContent = sub;
    this.intro.classList.add('on');
    window.clearTimeout(this.introTimer);
    this.introTimer = window.setTimeout(() => this.intro.classList.remove('on'), seconds * 1000);
  }

  /** Red edge flash when the player is hit. */
  flashDamage(): void {
    this.damageFlash.classList.remove('on');
    void this.damageFlash.offsetWidth;
    this.damageFlash.classList.add('on');
  }

  /** Arc on the screen edge pointing toward the shooter. angle: 0 = ahead, clockwise radians. */
  showDamageDirection(angle: number): void {
    this.damageDir.style.transform = `rotate(${angle}rad)`;
    this.damageDir.classList.add('on');
    window.clearTimeout(this.dirTimer);
    this.dirTimer = window.setTimeout(() => this.damageDir.classList.remove('on'), 700);
  }

  /** Crosshair tick when the player hits something. */
  showHitMarker(kill: boolean): void {
    this.hitMarker.classList.remove('on', 'kill');
    void this.hitMarker.offsetWidth;
    this.hitMarker.classList.add('on');
    if (kill) this.hitMarker.classList.add('kill');
    window.clearTimeout(this.hitTimer);
    this.hitTimer = window.setTimeout(() => this.hitMarker.classList.remove('on', 'kill'), kill ? 260 : 140);
  }

  /** Boss health bar: fraction 0..1, or null to hide it. */
  setBossBar(fraction: number | null, label?: string): void {
    this.bossBar.classList.toggle('hidden', fraction === null);
    if (label) this.bossLabel.textContent = label;
    if (fraction !== null) this.bossFill.style.width = `${Math.max(0, fraction) * 100}%`;
  }

  /** Progress strip: player position 0..1 along the stage, plus checkpoint ticks. */
  setProgress(fraction: number): void {
    this.progressPlayer.style.left = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
  }

  setProgressMarks(marks: number[]): void {
    for (const el of Array.from(this.progress.querySelectorAll('.mark'))) el.remove();
    for (const m of marks) {
      const el = document.createElement('i');
      el.className = 'mark';
      el.style.left = `${m * 100}%`;
      this.progress.appendChild(el);
    }
  }

  /** Zone name banner, auto-hidden after a short delay. */
  showZone(name: string, seconds = 2.5): void {
    this.zoneBanner.textContent = name;
    this.zoneBanner.classList.add('on');
    window.clearTimeout(this.zoneTimer);
    this.zoneTimer = window.setTimeout(() => this.zoneBanner.classList.remove('on'), seconds * 1000);
  }

  /** Floating score text at a screen position (client px). */
  popup(text: string, x: number, y: number): void {
    const el = document.createElement('div');
    el.className = 'popup';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.popups.appendChild(el);
    window.setTimeout(() => el.remove(), 900);
  }

  /** Lock-on bracket around the aim-assist target, or hidden. */
  setLockBracket(visible: boolean, x = 0, y = 0): void {
    this.lockBracket.classList.toggle('on', visible);
    if (visible) this.lockBracket.style.transform = `translate(${x}px, ${y}px)`;
  }

  setDebugVisible(visible: boolean): void {
    this.debugPanel.classList.toggle('hidden', !visible);
  }

  setDebugText(text: string): void {
    this.debugPanel.textContent = text;
  }

  /** Keep the pause-menu switches in step with the real state. */
  syncToggles(crtOn: boolean, debugOn: boolean): void {
    this.toggleCrt.checked = crtOn;
    this.toggleDebug.checked = debugOn;
  }
}
