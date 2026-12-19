/**
 * main.ts — entry point. Mounts the game on the #game canvas.
 */
import './style.css';
import { Game } from './game/Game';

/** Show a startup/runtime failure on screen so it can be reported instead of a silent black page. */
function showFatal(err: unknown): void {
  if (document.getElementById('fatal-error')) return;
  const msg = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  const box = document.createElement('pre');
  box.id = 'fatal-error';
  box.style.cssText =
    'position:fixed;left:8px;right:8px;bottom:8px;max-height:45vh;overflow:auto;z-index:9999;margin:0;padding:12px;' +
    'background:#200;color:#fbb;border:2px solid #f55;font:12px/1.4 monospace;white-space:pre-wrap;';
  box.textContent = `Xeno Strike failed to start:\n${msg}`;
  document.body.appendChild(box);
}
window.addEventListener('error', (e) => showFatal(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => {
  // Pointer Lock refusals are handled by the drag-aim fallback.
  if (e.reason instanceof DOMException && /pointer lock|pointerlock/i.test(e.reason.message)) return;
  showFatal(e.reason);
});

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing <canvas id="game"> in index.html');
}

try {
  const game = new Game(canvas);
  game.start();

  // Dev-only handle for poking at state from the browser console.
  if (import.meta.env.DEV) {
    (window as unknown as { game: Game }).game = game;
  }
} catch (e) {
  showFatal(e);
  throw e;
}
