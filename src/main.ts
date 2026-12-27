/**
 * Entry point & fixed-cadence animation loop for
 * Kai Po Che! — Uttarayan Physics Duel.
 */

import './style.css';
import { Game } from './engine/Game.ts';

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Canvas element #game-canvas not found.');
  }

  const game = new Game(canvas);
  let lastTimestamp = performance.now();

  const frame = (now: number): void => {
    const dt = (now - lastTimestamp) / 1000;
    lastTimestamp = now;

    game.update(dt);
    game.render();

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
