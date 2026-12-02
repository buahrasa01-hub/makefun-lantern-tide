// presentation.js — the bridge from the run's events to what the player sees and hears.
//
// The run emits small events (a kill, a hit, a wave clear, a boss volley); this module turns each
// into particles, floating text, screen shake and a synthesized sound. Keeping the fuss here means
// run.js stays the rules and the renderer stays the pictures.

import { PALETTE, RULES } from './config.js';

/** The colours each species bursts into when it dies, so its death reads as its own. */
const DEATH_COLORS = {
  drifter: [PALETTE.jelly, PALETTE.jellyGlow],
  dasher: [PALETTE.bat, PALETTE.batWing],
  splitter: [PALETTE.spawnling, PALETTE.minnow],
  minnow: [PALETTE.minnow, PALETTE.seaFoam],
  brute: [PALETTE.brute, PALETTE.brutePlate],
  spitter: [PALETTE.urchin, PALETTE.urchinSpike],
  boss: [PALETTE.boss, PALETTE.bossCore],
};

/**
 * Make the effects bridge. `particles` is the pooled effect system, `audio` the sound system and
 * `camera` the object the loop reads for its shake amount.
 */
export function createPresentation(particles, audio, camera) {
  /** React to one run event. Called for each event the loop drained this frame. */
  function handle(event) {
    switch (event.type) {
      case 'fire':
        particles.flare(event.x, event.y, { size: 20, color: PALETTE.boltCore, seconds: 0.1 });
        particles.burst(event.x, event.y, { count: 3, speed: 90, color: PALETTE.bolt, size: 2.5, seconds: 0.18, glow: true });
        break;
      case 'crash':
        particles.burst(event.x, event.y, { count: 14, speed: 200, color: PALETTE.seaFoam, size: 3, seconds: 0.45 });
        audio.play('hit');
        camera.amount = Math.max(camera.amount, 4);
        break;
      case 'hit':
        particles.burst(event.x, event.y, { count: event.killed ? 10 : 4, speed: 170, color: PALETTE.boltCore, size: 3, seconds: 0.28 });
        if (!event.killed) audio.play('hit');
        camera.amount = Math.max(camera.amount, 1.6);
        break;
      case 'kill':
        handleKill(event);
        break;
      case 'combo':
        if (event.risky) particles.ring(event.x, event.y, { color: PALETTE.white, size: 18, seconds: 0.3 });
        break;
      case 'ember':
        particles.flare(event.x, event.y, { size: 16, color: PALETTE.ember, seconds: 0.16 });
        particles.burst(event.x, event.y, { count: 5, speed: 120, color: PALETTE.gold, size: 2.5, seconds: 0.3 });
        particles.floatText(event.x, event.y - 10, `+${event.value}`, { color: PALETTE.gold, size: 17 });
        audio.play('ember');
        break;
      case 'heart':
        particles.burst(event.x, event.y, { count: 16, speed: 200, color: PALETTE.bad, size: 3.4, seconds: 0.6 });
        particles.floatText(event.x, event.y - 20, '+1 LANTERN', { color: PALETTE.bad, size: 22 });
        audio.play('powerup');
        break;
      case 'oil':
        particles.burst(event.x, event.y, { count: 14, speed: 180, color: PALETTE.urchinSpike, size: 3, seconds: 0.5 });
        particles.floatText(event.x, event.y - 20, '+1 SHIELD', { color: PALETTE.ok, size: 20 });
        audio.play('powerup');
        break;
      case 'shieldBreak':
        particles.ring(event.x, event.y, { color: PALETTE.ok, size: 26, seconds: 0.4 });
        particles.burst(event.x, event.y, { count: 18, speed: 260, color: PALETTE.ok, size: 3.5, seconds: 0.5 });
        particles.floatText(event.x, event.y - 24, 'SHIELD HELD', { color: PALETTE.ok, size: 22 });
        audio.play('hit');
        camera.amount = Math.max(camera.amount, 5);
        break;
      case 'hurt':
        particles.burst(event.x, event.y, { count: 26, speed: 320, color: PALETTE.bad, size: 4, seconds: 0.65 });
        particles.ring(event.x, event.y, { color: PALETTE.bad, size: 30, seconds: 0.5 });
        particles.floatText(event.x, event.y - 40, event.lives > 0 ? `${event.lives} LANTERNS LEFT` : 'LANTERN OUT', { color: PALETTE.bad, size: 22 });
        audio.play('hurt');
        camera.amount = Math.max(camera.amount, 10);
        break;
      case 'nova':
        particles.ring(event.x, event.y, { color: PALETTE.lanternWarm, size: 40, seconds: 0.6 });
        particles.ring(event.x, event.y, { color: PALETTE.white, size: 24, seconds: 0.4 });
        particles.burst(event.x, event.y, { count: 34, speed: 420, color: PALETTE.lanternWarm, size: 4, seconds: 0.7 });
        audio.play('nova');
        camera.amount = Math.max(camera.amount, 7);
        break;
      case 'waveClear':
        particles.floatText(640, 300, `WAVE CLEAR  +${event.bonus}`, { color: PALETTE.gold, size: 34, seconds: 1.6 });
        particles.burst(640, 240, { count: 30, speed: 260, color: PALETTE.gold, size: 3.6, seconds: 1.0 });
        audio.play('wave');
        break;
      case 'boon':
        audio.play('boon');
        break;
      case 'boss':
        audio.play('boss');
        camera.amount = Math.max(camera.amount, 12);
        break;
      case 'bossTelegraph':
        particles.floatText(640, 214, event.pattern.toUpperCase(), { color: PALETTE.warn, size: 22, seconds: 0.9 });
        break;
      case 'bossAct':
        camera.amount = Math.max(camera.amount, 6);
        break;
      case 'bossVolley':
      case 'bossRing':
        camera.amount = Math.max(camera.amount, 7);
        break;
      case 'bossDown':
        for (let i = 0; i < 8; i += 1) {
          particles.ring(640 + (i - 4) * 50, 360 + (i % 2) * 40, { color: i % 2 === 0 ? PALETTE.boss : PALETTE.bossCore, size: 30 + i * 6, seconds: 0.7 + i * 0.06 });
        }
        particles.floatText(640, 300, 'MOTHER OF SQUALLS FALLS', { color: PALETTE.bossCore, size: 30, seconds: 2.2 });
        camera.amount = Math.max(camera.amount, 16);
        audio.play('pop');
        break;
      case 'gameover':
        audio.play('over');
        camera.amount = Math.max(camera.amount, 12);
        break;
      default:
        break;
    }
  }

  /** A storm sprite dying: its own colours, a burst sized by its bulk, and its score line. */
  function handleKill(event) {
    const colors = DEATH_COLORS[event.kind] ?? [PALETTE.jelly, PALETTE.white];
    const big = event.kind === 'boss' ? 70 : event.kind === 'brute' ? 30 : 20;
    particles.burst(event.x, event.y, { count: event.kind === 'boss' ? 70 : 18, speed: big * 9, color: colors[0], size: event.kind === 'boss' ? 7 : 4, seconds: 0.8 });
    particles.burst(event.x, event.y, { count: 10, speed: big * 5, color: colors[1], size: 3, seconds: 0.5 });
    particles.shards(event.x, event.y, { count: 6, speed: big * 6, color: colors[0], size: 6 });
    particles.ring(event.x, event.y, { color: colors[1], size: big * 0.5, seconds: 0.4 });
    const label = event.risky ? `RISKY +${event.points}` : `+${event.points}`;
    particles.floatText(event.x, event.y - 26, label, { color: event.risky ? PALETTE.white : PALETTE.gold, size: event.risky ? 26 : 21 });
    if (event.risky) {
      particles.floatText(event.x, event.y - 54, 'TIDE COMBO', { color: PALETTE.combo, size: 14 });
    }
    audio.play('pop');
    if (event.points >= 400) camera.amount = Math.max(camera.amount, 6);
    else camera.amount = Math.max(camera.amount, 2.4);
  }

  /** Live flourish: embers leaving a struck sprite's wake between event frames. */
  function feel(event) {
    handle(event);
  }
  return { handle, feel };
}

/** The camera's shake object: `amount` in playfield pixels, read and decayed by the loop. */
export function createCamera() {
  return { amount: 0 };
}

/** The threshold above which the Tide Combo is considered "on fire" for HUD tinting. */
export const COMBO_FIRE_THRESHOLD = RULES.maxComboMultiplier - 2;
