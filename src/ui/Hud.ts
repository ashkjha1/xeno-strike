/**
 * Hud.ts — arcade HUD and menus as plain DOM. It never touches the 3D render loop;
 * Game pushes values in and receives callbacks out.
 */

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing HUD element #${id} in index.html`);
  return el as T;
}

export class Hud {
  private readonly lives = byId<HTMLElement>('hud-lives');
  private readonly score = byId<HTMLElement>('hud-score');
  private readonly weaponName = byId<HTMLElement>('hud-weapon-name');
  private readonly weaponBadge = byId<HTMLElement>('hud-weapon-badge');
  private readonly zoneBanner = byId<HTMLElement>('zone-banner');
  private readonly bossBar = byId<HTMLElement>('boss-bar');
  private readonly bossFill = byId<HTMLElement>('boss-fill');
  private readonly damageFlash = byId<HTMLElement>('damage-flash');
  private readonly lockBracket = byId<HTMLElement>('lock-bracket');
  private readonly popups = byId<HTMLElement>('popups');
  private readonly title = byId<HTMLElement>('title');
  private readonly pause = byId<HTMLElement>('pause');
  private readonly gameOver = byId<HTMLElement>('gameover');
  private readonly gameOverScore = byId<HTMLElement>('gameover-score');
  private readonly stageClear = byId<HTMLElement>('stageclear');
  private readonly stageClearScore = byId<HTMLElement>('stageclear-score');
  private readonly debugPanel = byId<HTMLElement>('debug-panel');
  private readonly toggleCrt = byId<HTMLInputElement>('toggle-crt');
  private readonly toggleDebug = byId<HTMLInputElement>('toggle-debug');
  private zoneTimer = 0;

  onResume: (() => void) | null = null;
  onRestart: (() => void) | null = null;
  onTitleClick: (() => void) | null = null;
  onCrtToggle: (() => void) | null = null;
  onDebugToggle: (() => void) | null = null;

  constructor() {
    byId<HTMLElement>('btn-resume').addEventListener('click', () => this.onResume?.());
    byId<HTMLElement>('btn-restart-pause').addEventListener('click', () => this.onRestart?.());
    byId<HTMLElement>('btn-restart-over').addEventListener('click', () => this.onRestart?.());
    byId<HTMLElement>('btn-restart-clear').addEventListener('click', () => this.onRestart?.());
    this.title.addEventListener('click', () => this.onTitleClick?.());
    this.toggleCrt.addEventListener('change', () => this.onCrtToggle?.());
    this.toggleDebug.addEventListener('change', () => this.onDebugToggle?.());
  }

  setLives(n: number): void {
    this.lives.textContent = n > 0 ? '◆'.repeat(n) : '—';
  }

  setScore(n: number): void {
    this.score.textContent = String(n).padStart(6, '0');
  }

  setWeapon(label: string, badge: string): void {
    this.weaponName.textContent = label;
    this.weaponBadge.textContent = badge;
  }

  showTitle(visible: boolean): void {
    this.title.classList.toggle('hidden', !visible);
  }

  setPause(visible: boolean): void {
    this.pause.classList.toggle('hidden', !visible);
  }

  setGameOver(visible: boolean, score = 0): void {
    this.gameOver.classList.toggle('hidden', !visible);
    this.gameOverScore.textContent = String(score).padStart(6, '0');
  }

  setStageClear(visible: boolean, score = 0): void {
    this.stageClear.classList.toggle('hidden', !visible);
    this.stageClearScore.textContent = String(score).padStart(6, '0');
  }

  /** Red edge flash when the player is hit. */
  flashDamage(): void {
    this.damageFlash.classList.remove('on');
    void this.damageFlash.offsetWidth;
    this.damageFlash.classList.add('on');
  }

  /** Boss health bar: fraction 0..1, or null to hide it. */
  setBossBar(fraction: number | null): void {
    this.bossBar.classList.toggle('hidden', fraction === null);
    if (fraction !== null) this.bossFill.style.width = `${Math.max(0, fraction) * 100}%`;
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
