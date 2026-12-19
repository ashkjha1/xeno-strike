/**
 * TouchControls.ts — on-screen controls for phones and tablets. A floating joystick on
 * the left, drag-to-look on the right, and buttons for fire, jump, roll, crouch and pause.
 * Everything feeds the same Input the keyboard uses. Only shown while playing.
 */
import { TOUCH } from '../config';
import type { Input } from '../engine/Input';
import { Settings } from '../engine/Settings';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} in index.html`);
  return el as T;
}

/** Pointer capture can fail for synthetic events; the controls still work without it. */
function capture(el: HTMLElement, id: number): void {
  try {
    el.setPointerCapture(id);
  } catch {
    /* ignore */
  }
}

export class TouchControls {
  private readonly root = byId<HTMLElement>('touch');
  private readonly joyZone = byId<HTMLElement>('joy-zone');
  private readonly joyBase = byId<HTMLElement>('joy-base');
  private readonly joyKnob = byId<HTMLElement>('joy-knob');
  private readonly lookZone = byId<HTMLElement>('look-zone');

  private visible = false;
  private joyId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private lookId: number | null = null;
  private lookX = 0;
  private lookY = 0;

  constructor(private readonly input: Input, private readonly onFirstTouch: () => void) {
    this.blockBrowserGestures();

    this.joyZone.addEventListener('pointerdown', (e) => this.joyDown(e));
    this.joyZone.addEventListener('pointermove', (e) => this.joyMove(e));
    this.joyZone.addEventListener('pointerup', (e) => this.joyUp(e));
    this.joyZone.addEventListener('pointercancel', (e) => this.joyUp(e));

    this.lookZone.addEventListener('pointerdown', (e) => this.lookDown(e));
    this.lookZone.addEventListener('pointermove', (e) => this.lookMove(e));
    this.lookZone.addEventListener('pointerup', (e) => this.lookUp(e));
    this.lookZone.addEventListener('pointercancel', (e) => this.lookUp(e));

    const buttons: Array<[string, string]> = [
      ['btn-fire', TOUCH.fire],
      ['btn-jump', TOUCH.jump],
      ['btn-roll', TOUCH.roll],
      ['btn-crouch', TOUCH.crouch],
      ['btn-pause', TOUCH.pause],
    ];
    for (const [id, code] of buttons) this.wireButton(byId<HTMLElement>(id), code);
    this.wireFireDrag(byId<HTMLElement>('btn-fire'));
  }

  /**
   * Stop the browser from zooming or scrolling the page under the controls: pinch,
   * double-tap and iOS gesture zoom. Without this, a fast tap on FIRE can zoom the
   * page, and the game then stays zoomed in.
   */
  private blockBrowserGestures(): void {
    const opts: AddEventListenerOptions = { passive: false };
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) e.preventDefault();
    }, opts);
    document.addEventListener('gesturestart', (e) => e.preventDefault(), opts);
    document.addEventListener('gesturechange', (e) => e.preventDefault(), opts);

    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd < 350) e.preventDefault();
      lastTouchEnd = now;
    }, opts);
    this.root.addEventListener('touchstart', (e) => e.preventDefault(), opts);
  }

  /** Show while playing; hiding releases everything so nothing stays stuck down. */
  setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    this.root.classList.toggle('on', v);
    if (!v) {
      this.input.clearTouch();
      this.joyRelease();
      this.lookId = null;
    }
  }

  private wireButton(el: HTMLElement, code: string): void {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      capture(el, e.pointerId);
      this.onFirstTouch();
      el.classList.add('down');
      this.input.setVirtual(code, true);
    });
    const release = (e: PointerEvent) => {
      e.stopPropagation();
      el.classList.remove('down');
      this.input.setVirtual(code, false);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }

  /**
   * Hold FIRE and drag the same finger to aim. FIRE stays held the whole time (the button
   * already captured the pointer), and the movement feeds the camera like the look zone.
   */
  private wireFireDrag(el: HTMLElement): void {
    let id: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let dragging = false;
    el.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      id = e.pointerId;
      lastX = startX = e.clientX;
      lastY = startY = e.clientY;
      dragging = false;
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      // A plain tap jitters a few pixels; only start aiming after a real drag.
      if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) < 6) return;
      if (!dragging) {
        dragging = true;
        el.classList.add('aiming');
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }
      this.input.addTouchLook(e.clientX - lastX, e.clientY - lastY, Settings.fireDragSens);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      dragging = false;
      el.classList.remove('aiming');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  private joyDown(e: PointerEvent): void {
    if (this.joyId !== null) return;
    e.preventDefault();
    this.joyId = e.pointerId;
    capture(this.joyZone, e.pointerId);
    this.onFirstTouch();
    const zone = this.joyZone.getBoundingClientRect();
    this.joyOriginX = e.clientX;
    this.joyOriginY = e.clientY;
    this.joyBase.style.left = `${e.clientX - zone.left}px`;
    this.joyBase.style.top = `${e.clientY - zone.top}px`;
    this.joyBase.classList.add('on');
    this.joyMove(e);
  }

  private joyMove(e: PointerEvent): void {
    if (e.pointerId !== this.joyId) return;
    const r = TOUCH.joystickRadius;
    const dx = e.clientX - this.joyOriginX;
    const dy = e.clientY - this.joyOriginY;
    const len = Math.hypot(dx, dy);
    const k = len > r ? r / len : 1;
    const kx = dx * k;
    const ky = dy * k;
    this.joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
    const mag = Math.hypot(kx, ky) / r;
    if (mag < TOUCH.deadzone) {
      this.input.setTouchMove(0, 0);
    } else {
      this.input.setTouchMove(kx / r, -ky / r);
    }
  }

  private joyUp(e: PointerEvent): void {
    if (e.pointerId !== this.joyId) return;
    this.joyRelease();
  }

  private joyRelease(): void {
    this.joyId = null;
    this.joyBase.classList.remove('on');
    this.joyKnob.style.transform = 'translate(0px, 0px)';
    this.input.setTouchMove(0, 0);
  }

  private lookDown(e: PointerEvent): void {
    if (this.lookId !== null) return;
    e.preventDefault();
    this.lookId = e.pointerId;
    capture(this.lookZone, e.pointerId);
    this.onFirstTouch();
    this.lookX = e.clientX;
    this.lookY = e.clientY;
  }

  private lookMove(e: PointerEvent): void {
    if (e.pointerId !== this.lookId) return;
    this.input.addTouchLook(e.clientX - this.lookX, e.clientY - this.lookY);
    this.lookX = e.clientX;
    this.lookY = e.clientY;
  }

  private lookUp(e: PointerEvent): void {
    if (e.pointerId === this.lookId) this.lookId = null;
  }
}
