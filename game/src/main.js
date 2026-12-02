// main.js — boot and the one loop. It builds the run, the renderer, input, audio and the effects
// bridge, reads the URL for a seed and a staged screenshot scene, and drives four things per
// frame: input, the fixed-step simulation, the presentation bridge (particles, sound, shake) and
// the draw.
//
// ?seed=N makes a run repeat exactly. ?shot=start|play|boons|boss|end (with &seed=N) stages that
// scene instead of running the loop, paints it a dozen frames and sets window.__shotReady for the
// screenshot tool. With no query the game is a normal, playable run from the title screen.

import { BEST_KEY, FIELD, MAX_FRAME, RULES, STEP } from './config.js';
import { createRandom, SEED_MAX } from './rng.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { chooseBoon, createRun, drainEvents, newGame, resetRun, startWave, stepRun } from './run.js';
import { createStagedRun, driftTitleScene, stageScene } from './shots.js';
import { createPresentation, createCamera } from './presentation.js';
import { createRenderer } from './render.js';
import {
  boonCardAt, drawBoonDraft, drawGameOverScreen, drawHud, drawPauseScreen, drawTitleScreen,
  drawWaveBanner,
} from './hud.js';
import { SCREEN_BOONS, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './screens.js';

/** How many frames a staged scene is painted before window.__shotReady turns true. */
const SHOT_FRAMES = 12;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The seed in the URL, or a random one: a run is always seeded, so it always repeats. */
function seedFromUrl(params) {
  const value = Number.parseInt(params.get('seed') ?? '', 10);
  if (Number.isInteger(value) && value >= 0 && value < SEED_MAX) return value;
  return Math.floor(Math.random() * SEED_MAX);
}

/**
 * Paint one frame of the current screen. All screens draw the harbor beneath them, so a title,
 * pause or game-over frame still shows the living sea; the HUD is drawn in play and behind the
 * overlays, so score, lanterns and wave number are visible at every arcade moment.
 */
function drawFrame(renderer, run, screen, best, hoveredBoon) {
  const t = run.time;
  renderer.begin(t);
  renderer.shake(run.screenshake, t);
  // The cast, back to front: storm sprites above the water, then drops, the keeper and bolts.
  for (const enemy of run.entities.enemies) if (enemy.active) renderer.drawEnemy(enemy, t);
  for (const drop of run.entities.drops) if (drop.active) renderer.drawDrop(drop, t);
  renderer.drawPlayer(run.player, t);
  for (const bolt of run.entities.bolts) if (bolt.active) renderer.drawBolt(bolt);
  for (const shot of run.entities.shots) if (shot.active) renderer.drawEnemyShot(shot, t);
  if (run.player.nova > 0) {
    renderer.radialGlow(run.player.x, run.player.y - 40, RULES.novaRadius * (1.1 - run.player.nova), '#ffcf6b', run.player.nova * 0.5);
  }
  if (run.novaFlash > 0) {
    renderer.ctx.fillStyle = `rgba(255,236,190,${run.novaFlash * 0.35})`;
    renderer.ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  if (run.particles !== undefined) renderer.drawEffects(run.particles);

  if (screen === SCREEN_TITLE) {
    drawTitleScreen(renderer, run, best);
    return;
  }
  drawHud(renderer, run, best);
  drawWaveBanner(renderer, run.banner);
  if (screen === SCREEN_BOONS) drawBoonDraft(renderer, run, run.offer, hoveredBoon);
  else if (screen === SCREEN_PAUSED) drawPauseScreen(renderer, run);
  else if (screen === SCREEN_OVER) drawGameOverScreen(renderer, run, best);
}

/** Play a run for real: the title, waves, drafts, pause and game over, all from input. */
function runGame(renderer, audio) {
  const params = new URLSearchParams(window.location.search);
  const seed = seedFromUrl(params);
  const random = createRandom(seed);
  const run = createRun(seed, random);
  run.particles = createParticles(random.next);
  run.best = readBest();
  const camera = createCamera();
  const presentation = createPresentation(run.particles, audio, camera);
  const input = createInput(renderer.ctx.canvas, (x, y) => renderer.toField(x, y));
  const status = document.getElementById('status');
  const muteLabel = document.getElementById('mute-state');
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let hoveredBoon = -1;
  let pointerX = FIELD.width / 2;
  let pointerY = FIELD.height - 260;

  function announce(message) {
    if (status !== null) status.textContent = message;
  }

  function showMute() {
    if (muteLabel !== null) muteLabel.textContent = audio.isMuted() ? 'OFF' : 'ON';
  }

  function beginFreshRun() {
    resetRun(run, seed, random);
    run.best = readBest();
    run.particles.clear();
    pointerX = run.player.x;
    pointerY = run.player.y - 220;
    newGame(run);
    screen = SCREEN_PLAY;
    hoveredBoon = -1;
    accumulator = 0;
    announce(`Wave 1. ${run.lives} lanterns. Hold the pier.`);
  }

  function finishRun() {
    screen = SCREEN_OVER;
    if (run.score > run.best) {
      run.best = run.score;
      saveBest(run.best);
    }
    announce(`Game over. Final score ${run.score}. Best ${run.best}. Waves survived ${run.wavesSurvived}.`);
  }

  /** Read the pointer into the aim, hover the draft cards, and turn a click into a pick. */
  function updatePointer() {
    const pointer = input.aim();
    if (pointer.inside) {
      pointerX = pointer.x;
      pointerY = pointer.y;
    }
    run.player.aimX = pointerX;
    run.player.aimY = pointerY;
    hoveredBoon = screen === SCREEN_BOONS ? boonCardAt(pointerX, pointerY) : -1;
    const clicks = input.takeClicks();
    if (clicks === 0) return;
    if (screen === SCREEN_BOONS) {
      const card = boonCardAt(pointerX, pointerY);
      if (card !== -1) pickBoon(card);
    } else if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      beginFreshRun();
    }
  }

  function pickBoon(slot) {
    const boon = chooseBoon(run, slot);
    if (boon === null) return;
    screen = SCREEN_PLAY;
    hoveredBoon = -1;
    accumulator = 0;
    announce(`Took ${boon.name}. Wave ${run.wave}. ${run.lives} lanterns.`);
  }

  function handleKeys() {
    const actions = input.takeActions();
    if ((actions & ACTION_MUTE) !== 0) {
      audio.toggleMute();
      showMute();
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_BOONS) {
      const picked = input.takeBoonPick();
      if (picked >= 1 && picked <= 3) pickBoon(picked - 1);
      return;
    }
    if ((actions & ACTION_RESTART) !== 0) {
      beginFreshRun();
      return;
    }
    if ((actions & ACTION_CONFIRM) !== 0 && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      beginFreshRun();
      return;
    }
    if (screen === SCREEN_PLAY && (actions & ACTION_PAUSE) !== 0) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM)) !== 0) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  /** One fixed simulation step for whatever screen is up. */
  function step() {
    run.time += STEP;
    run.particles.update(STEP);
    if (screen === SCREEN_TITLE) {
      driftTitleScene(run, STEP);
      return;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) {
      run.player.lanternPhase += STEP;
      return;
    }
    if (screen === SCREEN_BOONS) {
      for (const enemy of run.entities.enemies) {
        enemy.wobble += STEP * 2.4;
        enemy.hitFlash = Math.max(0, enemy.hitFlash - STEP * 3.4);
      }
      return;
    }
    const intent = {
      move: input.moveAxis(),
      fire: input.isFiring() && run.phase === 'wave',
      aimX: run.player.aimX,
      aimY: run.player.aimY,
    };
    const wasOver = run.over;
    stepRun(run, STEP, intent);
    for (const event of drainEvents(run)) presentation.handle(event);
    if (run.screenshake > 0) run.screenshake = Math.max(0, run.screenshake - STEP * 22);
    if (!wasOver && run.over) finishRun();
    else if (run.phase === 'draft' && screen === SCREEN_PLAY) {
      screen = SCREEN_BOONS;
      hoveredBoon = -1;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    audio.unlock();
    updatePointer();
    handleKeys();
    while (accumulator >= STEP) {
      step();
      accumulator -= STEP;
    }
    drawFrame(renderer, run, screen, run.best, hoveredBoon);
  }

  // The title's harbor is alive before the first frame: a few drifters far offshore.
  newGame(run);
  run.phase = 'ready';
  announce('LANTERN TIDE. Click or press Enter to start.');
  showMute();
  requestAnimationFrame(frame);

  // Leaving the tab pauses a running game rather than letting the tide come in unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  // A silent no-op reference keeps the imported startWave in the module graph for staged scenes.
  void startWave;
}

/** Stage a screenshot scene into a fresh run, paint it a dozen frames, then set __shotReady. */
function runShot(name, renderer, audio) {
  const params = new URLSearchParams(window.location.search);
  const seed = seedFromUrl(params);
  const run = createStagedRun(seed);
  const random = createRandom((seed ^ 0x9e3779b9) >>> 0);
  run.particles = createParticles(random.next);
  const camera = createCamera();
  const presentation = createPresentation(run.particles, audio, camera);
  const scene = stageScene(name, run);
  // The scene's own queued events (boss entry, wave clear) are drained so the frame starts settled.
  for (const event of drainEvents(run)) presentation.handle(event);
  run.screenshake = 0;
  let painted = 0;
  let last = performance.now();
  function paint(now) {
    requestAnimationFrame(paint);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // Let the scene breathe a little: particles settle, embers bob, bolts creep forward.
    if (painted < SHOT_FRAMES) {
      if (name === 'play' || name === 'boss') {
        for (const bolt of run.entities.bolts) {
          if (bolt.active) {
            bolt.x += bolt.vx * dt * 0.16;
            bolt.y += bolt.vy * dt * 0.16;
          }
        }
      }
      run.particles.update(dt);
      run.player.lanternPhase += dt;
      run.time += dt;
    }
    drawFrame(renderer, run, scene.screen, scene.best, scene.hovered ?? -1);
    painted += 1;
    if (painted >= SHOT_FRAMES) window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Boot: build the canvas view and sound, then choose between a staged shot and a real run. */
function boot() {
  const canvas = document.getElementById('game');
  const renderer = createRenderer(canvas);
  const audio = createAudio();
  window.addEventListener('resize', () => renderer.resize());
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot !== null) runShot(shot, renderer, audio);
  else runGame(renderer, audio);
}

boot();
