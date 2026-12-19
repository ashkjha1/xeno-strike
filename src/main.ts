/**
 * main.ts — entry point. Mounts the game on the #game canvas.
 */
import './style.css';
import { Game } from './game/Game';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing <canvas id="game"> in index.html');
}

const game = new Game(canvas);
game.start();

// Dev-only handle for poking at state from the browser console.
if (import.meta.env.DEV) {
  (window as unknown as { game: Game }).game = game;
}
