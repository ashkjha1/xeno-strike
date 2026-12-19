/**
 * Input.ts — keyboard + Pointer Lock mouse. Polled once per fixed step.
 * Keys are tracked by KeyboardEvent.code so bindings are layout-independent.
 */
import { Settings } from './Settings';
import { MOUSE, TOUCH } from '../config';

/** Touch devices never get Pointer Lock, so the game runs without it. `?touch` forces it for testing. */
function detectTouchMode(): boolean {
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia('(pointer: coarse)').matches;
}

export class Input {
  private held = new Set<string>();
  private pressedThisFrame = new Set<string>();
  private releasedThisFrame = new Set<string>();
  private mouseHeld = new Set<number>();
  private mousePressedThisFrame = new Set<number>();
  private mouseDx = 0;
  private mouseDy = 0;

  /** True on touch devices: play without Pointer Lock, with on-screen controls. */
  readonly touchMode = detectTouchMode();
  /** Left stick: x right (+), y forward (+), each -1..1. */
  readonly touchMove = { x: 0, y: 0 };

  /** Fired when pointer lock is gained or lost. */
  onLockChange: ((locked: boolean) => void) | null = null;
  /** Called when the browser refuses Pointer Lock; the game then plays with drag-to-aim. */
  onLockFailed: (() => void) | null = null;
  /** True when Pointer Lock is unavailable: mouse movement aims only while LMB is held. */
  dragAim = false;
  /** Fired on any key press (for debug toggles, UI). */
  onKeyDown: ((code: string) => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) {
        this.held.add(e.code);
        this.pressedThisFrame.add(e.code);
        this.onKeyDown?.(e.code);
      }
      if (this.shouldBlockDefault(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      this.releasedThisFrame.add(e.code);
    });
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousedown', (e) => {
      this.mouseHeld.add(e.button);
      this.mousePressedThisFrame.add(e.button);
    });
    window.addEventListener('mouseup', (e) => this.mouseHeld.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('mousemove', (e) => {
      if (this.isLocked() || (this.dragAim && this.mouseHeld.has(0))) {
        this.mouseDx += e.movementX;
        this.mouseDy += e.movementY;
      }
    });
    document.addEventListener('pointerlockerror', () => this.onLockFailed?.());
    document.addEventListener('pointerlockchange', () => {
      this.held.clear();
      this.mouseHeld.clear();
      this.onLockChange?.(this.isLocked());
    });
  }

  private shouldBlockDefault(code: string): boolean {
    // Stop Space/arrows from scrolling and F-keys/Tab from doing browser things we need.
    return code === 'Space' || code.startsWith('Arrow') || code === 'Backquote' || code === 'Tab';
  }

  isLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestLock(): void {
    if (!this.isLocked()) {
      try {
        // Newer Chrome returns a promise that rejects when the lock is refused.
        const r = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (r && typeof r.catch === 'function') r.catch(() => this.onLockFailed?.());
      } catch {
        this.onLockFailed?.();
      }
      if (!this.canvas.requestPointerLock) this.onLockFailed?.();
    }
  }

  exitLock(): void {
    if (this.isLocked()) document.exitPointerLock();
  }

  /** True while any of the given key codes is held. */
  isDown(codes: readonly string[]): boolean {
    return codes.some((c) => this.held.has(c));
  }

  /** True only on the fixed step where any of the codes was pressed. */
  wasPressed(codes: readonly string[]): boolean {
    return codes.some((c) => this.pressedThisFrame.has(c));
  }

  /** True only on the fixed step where any of the codes was released. */
  wasReleased(codes: readonly string[]): boolean {
    return codes.some((c) => this.releasedThisFrame.has(c));
  }

  /** Virtual key from an on-screen button. Works like a keyboard key. */
  setVirtual(code: string, down: boolean): void {
    if (down) {
      if (this.held.has(code)) return;
      this.held.add(code);
      this.pressedThisFrame.add(code);
    } else {
      if (!this.held.has(code)) return;
      this.held.delete(code);
      this.releasedThisFrame.add(code);
    }
  }

  /** Joystick input from the touch layer. */
  setTouchMove(x: number, y: number): void {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  /** Drag-to-look from the touch layer, in pixels like mouse motion. */
  addTouchLook(dx: number, dy: number, extraScale = 1): void {
    // CameraRig multiplies by the mouse sensitivity, so divide it back out for touch.
    const k = (TOUCH.lookScale * Settings.touchSens * extraScale) / Math.max(0.05, Settings.mouseSens);
    this.mouseDx += dx * k;
    this.mouseDy += dy * k;
  }

  /** Release every touch button and the stick (used when the controls hide). */
  clearTouch(): void {
    for (const code of Object.values(TOUCH)) {
      if (typeof code === 'string' && code.startsWith('Touch')) this.setVirtual(code, false);
    }
    this.setTouchMove(0, 0);
  }

  mouseDown(button: number = MOUSE.fire): boolean {
    if (button === MOUSE.fire && this.held.has(TOUCH.fire)) return true;
    return this.mouseHeld.has(button);
  }

  mouseWasPressed(button: number = MOUSE.fire): boolean {
    if (button === MOUSE.fire && this.pressedThisFrame.has(TOUCH.fire)) return true;
    return this.mousePressedThisFrame.has(button);
  }

  /** Returns and clears accumulated relative mouse motion (pixels). */
  consumeMouse(): { dx: number; dy: number } {
    const out = { dx: this.mouseDx, dy: this.mouseDy };
    this.mouseDx = 0;
    this.mouseDy = 0;
    return out;
  }

  /** Clears one-shot edges. Call once at the end of every fixed step. */
  endStep(): void {
    this.pressedThisFrame.clear();
    this.releasedThisFrame.clear();
    this.mousePressedThisFrame.clear();
  }
}
