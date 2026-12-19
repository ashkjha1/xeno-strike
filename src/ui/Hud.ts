/**
 * Hud.ts — arcade HUD and menus as plain DOM. It never touches the 3D render loop;
 * Game pushes values in and receives callbacks out.
 */
import { WEAPONS, WEAPON_INFO, WEAPON_LINES } from '../config';
import { Settings, type DifficultyId, type PrefKey, type Quality } from '../engine/Settings';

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
  private readonly hpFill = byId<HTMLElement>('hud-hp-fill');
  private readonly hpLag = byId<HTMLElement>('hud-hp-lag');
  private readonly hpText = byId<HTMLElement>('hud-hp-text');
  private readonly lowHp = byId<HTMLElement>('lowhp');
  private lastHp = -1;
  private readonly rollFill = byId<HTMLElement>('hud-roll-fill');
  private readonly weaponName = byId<HTMLElement>('hud-weapon-name');
  private readonly weaponBadge = byId<HTMLElement>('hud-weapon-badge');
  private readonly zoneBanner = byId<HTMLElement>('zone-banner');
  private readonly bossBar = byId<HTMLElement>('boss-bar');
  private readonly bossLabel = byId<HTMLElement>('boss-label');
  private readonly bossFill = byId<HTMLElement>('boss-fill');
  private readonly damageFlash = byId<HTMLElement>('damage-flash');
  private readonly hitRing = byId<HTMLElement>('hit-ring');
  private readonly hitArcs: Array<{ el: HTMLElement; x: number; z: number; t: number; dur: number }> = [];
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
  private settingsOrigin: HTMLElement | null = null;
  private zoneTimer = 0;
  private introTimer = 0;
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
      if ((e.target as HTMLElement).closest('.diff-btn, .btn, .wcard')) return;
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
    this.buildWeaponCards();

    this.toggleFps.checked = Settings.showFps;
    this.fpsEl.classList.toggle('hidden', !Settings.showFps);
    this.toggleFps.addEventListener('change', () => {
      Settings.showFps = this.toggleFps.checked;
      this.fpsEl.classList.toggle('hidden', !Settings.showFps);
    });

    for (const b of this.fsButtons) b.addEventListener('click', () => this.onFullscreen?.());
    const fsOk = !!document.documentElement.requestFullscreen;
    for (const b of this.fsButtons) b.classList.toggle('hidden', !fsOk);

    this.wireSettings();
  }

  /** Bind every [data-set] control to Settings, plus the special volume/quality ones. */
  private wireSettings(): void {
    const panel = byId<HTMLElement>('settings');
    const controls = Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-set]'));
    const sync = () => {
      for (const el of controls) {
        const key = el.dataset.set as PrefKey;
        const v = Settings.get(key);
        if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = Boolean(v);
        else el.value = String(v);
      }
      volume.value = String(Settings.volume);
      quality.value = Settings.quality;
    };
    const volume = byId<HTMLInputElement>('set-volume');
    const quality = byId<HTMLSelectElement>('set-quality');
    for (const el of controls) {
      const key = el.dataset.set as PrefKey;
      el.addEventListener('input', () => {
        const kind = typeof Settings.get(key);
        const v = el instanceof HTMLInputElement && el.type === 'checkbox'
          ? el.checked
          : kind === 'number' ? Number(el.value) : el.value;
        Settings.set(key, v as never);
      });
    }
    volume.addEventListener('input', () => {
      Settings.volume = Number(volume.value);
      this.onVolume?.(Settings.volume);
    });
    quality.addEventListener('change', () => {
      Settings.quality = quality.value as Quality;
      this.onQuality?.(Settings.quality);
    });
    byId<HTMLElement>('btn-settings-reset').addEventListener('click', () => {
      Settings.reset();
      sync();
      this.onVolume?.(Settings.volume);
      this.onQuality?.(Settings.quality);
      this.toggleFps.checked = Settings.showFps;
      this.fpsEl.classList.toggle('hidden', !Settings.showFps);
    });
    const open = (from: HTMLElement) => {
      this.settingsOrigin = from;
      from.classList.add('hidden');
      sync();
      panel.classList.remove('hidden');
    };
    byId<HTMLElement>('btn-settings-pause').addEventListener('click', () => open(this.pause));
    byId<HTMLElement>('btn-settings-title').addEventListener('click', () => open(this.title));
    byId<HTMLElement>('btn-settings-back').addEventListener('click', () => {
      panel.classList.add('hidden');
      this.settingsOrigin?.classList.remove('hidden');
      this.settingsOrigin = null;
    });
    sync();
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

  /** Health bar: green > 50%, yellow 25-50%, red below with a pulse and screen-edge vignette. */
  setHealth(cur: number, max: number): void {
    if (cur === this.lastHp) return;
    const rising = cur > this.lastHp;
    this.lastHp = cur;
    const f = Math.max(0, Math.min(1, cur / max));
    this.hpFill.style.width = `${f * 100}%`;
    this.hpFill.className = f > 0.5 ? 'good' : f > 0.25 ? 'mid' : 'low';
    this.hpText.textContent = `HP ${Math.max(0, Math.ceil(cur))}`;
    // The white "lag" bar trails behind on damage and snaps up on healing.
    this.hpLag.style.transition = rising ? 'none' : 'width 0.6s ease-out 0.25s';
    this.hpLag.style.width = `${f * 100}%`;
    this.lowHp.classList.toggle('on', f > 0 && f <= 0.25);
  }

  setShield(on: boolean): void {
    this.shield.classList.toggle('on', on);
  }

  /** Roll readiness 0..1. */
  setRoll(fraction: number): void {
    this.rollFill.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
  }

  /** Title-screen loadout picker: one card per starting weapon with stat bars. */
  private buildWeaponCards(): void {
    const host = byId<HTMLElement>('weapon-cards');
    const cards: HTMLElement[] = [];
    const bar = (label: string, frac: number) =>
      `<div class="wbar"><span>${label}</span><div><i style="width:${Math.round(Math.max(0.08, Math.min(1, frac)) * 100)}%"></i></div></div>`;
    for (const line of WEAPON_LINES) {
      const w = WEAPONS[line][0];
      const info = WEAPON_INFO[line];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'wcard';
      card.dataset.weapon = line;
      card.innerHTML =
        `<div class="wname"><b>${info.icon}</b> ${info.name}</div>` +
        bar('DMG', w.damage / 4) +
        bar('RATE', 1 / w.cooldown / 4) +
        bar('RANGE', (w.speed * w.life) / 160) +
        `<div class="wblurb">${info.blurb}</div>`;
      card.addEventListener('click', () => {
        Settings.set('weapon', line);
        sync();
      });
      host.appendChild(card);
      cards.push(card);
    }
    const sync = () => {
      for (const c of cards) c.classList.toggle('on', c.dataset.weapon === Settings.weapon);
    };
    sync();
  }

  setWeapon(label: string, badge: string): void {
    this.weaponName.textContent = label;
    this.weaponBadge.textContent = badge;
  }

  /** Leaving a menu for play also closes the settings panel. */
  private closeSettingsPanel(): void {
    byId<HTMLElement>('settings').classList.add('hidden');
    this.settingsOrigin = null;
  }

  showTitle(visible: boolean): void {
    if (!visible) this.closeSettingsPanel();
    this.title.classList.toggle('hidden', !visible);
    if (visible) this.refreshBest();
  }

  setPause(visible: boolean): void {
    if (!visible) this.closeSettingsPanel();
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

  /**
   * Show an arc on a ring around the crosshair pointing toward a damage source.
   * (x, z) is the attacker's world position; it keeps tracking as the camera turns.
   */
  addHitIndicator(x: number, z: number, damage: number, kind: 'hit' | 'shield' = 'hit'): void {
    if (this.hitArcs.length === 0) {
      for (let i = 0; i < 4; i++) {
        const el = document.createElement('div');
        el.className = 'hit-arc';
        el.appendChild(document.createElement('i'));
        el.appendChild(document.createElement('b'));
        this.hitRing.appendChild(el);
        this.hitArcs.push({ el, x: 0, z: 0, t: 0, dur: 1 });
      }
    }
    // Reuse an arc already pointing at (about) the same attacker, else a free one, else the oldest.
    let slot = this.hitArcs.find((a) => a.t > 0 && Math.hypot(a.x - x, a.z - z) < 3);
    slot ??= this.hitArcs.find((a) => a.t <= 0);
    slot ??= this.hitArcs.reduce((o, a) => (a.t < o.t ? a : o));
    slot.x = x;
    slot.z = z;
    slot.dur = slot.t = 1.4;
    slot.el.classList.toggle('shield', kind === 'shield');
    slot.el.style.setProperty('--s', String(0.8 + Math.min(1, damage / 30) * 0.7));
    slot.el.style.display = 'block';
  }

  /** Per-frame: rotate every live arc toward its source relative to the camera. */
  updateHitIndicators(dt: number, fx: number, fz: number, rx: number, rz: number, px: number, pz: number): void {
    for (const a of this.hitArcs) {
      if (a.t <= 0) continue;
      a.t -= dt;
      if (a.t <= 0) {
        a.el.style.display = 'none';
        continue;
      }
      const dx = a.x - px;
      const dz = a.z - pz;
      const angle = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
      a.el.style.transform = `rotate(${angle}rad)`;
      a.el.style.opacity = String(Math.min(1, (a.t / a.dur) * 1.5));
    }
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
