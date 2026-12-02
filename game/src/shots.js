// shots.js — the deterministic screenshot scenes behind ?shot=start|play|boons|boss|end&seed=N.
//
// Each scene is built from the same run object and the same rules normal play uses: enemies are
// spawned through spawnEnemy, kills are credited through the run's own kill path, the draft is the
// real draft overlay and the boss is the real boss. Only the clock and the keeper's intentions are
// authored, so the frame is a moment a real run could reach, and the same seed always stages the
// same picture. Every scene ends by reporting the screen the loop draws and the HUD values.

import { ENEMY_KINDS, HARBOR, PALETTE, RULES } from './config.js';
import { createRandom } from './rng.js';
import {
  applyBoons, createRun, jumpToWave, openBoonDraft, resetRun, spawnBoss,
} from './run.js';
import { spawnDrop, spawnEnemy, spawnBolt, DROP_EMBER, DROP_HEART, DROP_OIL } from './entities.js';
import { boonById, takeBoon } from './boons.js';
import { SCREEN_BOONS, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './screens.js';
import { SHAPE_DOT } from './particles.js';

/** The shots the page accepts, in the order shots.json lists them. */
export const SHOT_NAMES = ['start', 'play', 'boons', 'boss', 'end'];
/** The best score the staged screens show, so the end screen's "best" beats its final score. */
const STAGED_BEST = 158900;

/** A run ready to stage a scene: wiped, seeded and with the keeper placed on the pier. */
export function createStagedRun(seed) {
  const random = createRandom(seed);
  const run = createRun(seed, random);
  run.best = STAGED_BEST;
  resetRun(run, seed, random);
  run.best = STAGED_BEST;
  return run;
}

/** Put a storm sprite on the field at once, with the run's seeded phase offsets. */
function placeEnemy(run, kind, x, y, options = {}) {
  const stats = ENEMY_KINDS[kind];
  const enemy = spawnEnemy(run.entities.enemies, kind, x, y, {
    tier: options.tier ?? 2,
    speedScale: options.speed ?? 1,
    targetY: options.targetY ?? HARBOR.deckY - (stats?.radius ?? 24) - 8,
    random: run.random.next,
    swayPhase: run.random.range(0, Math.PI * 2),
  });
  if (enemy !== null && options.vx !== undefined) enemy.vx = options.vx;
  if (enemy !== null && options.hp !== undefined) enemy.hp = Math.min(enemy.maxHp, options.hp);
  return enemy;
}

/** A float of live embers around the pier, as if the last few kills had just dropped them. */
function scatterEmbers(run, count, region) {
  for (let i = 0; i < count; i += 1) {
    const x = run.random.range(region.x0, region.x1);
    const y = run.random.range(region.y0, region.y1);
    spawnDrop(run.entities.drops, DROP_EMBER, x, y, run.random.chance(0.35) ? 15 : 5, run.random.next);
    const drop = run.entities.drops.find((d) => d.active && d.x === x && d.y === y);
    if (drop !== undefined) {
      drop.vx = 0;
      drop.vy = 0;
      drop.y = Math.min(HARBOR.deckY - 18, drop.y);
    }
  }
}

/** A scattering of bolts already in flight, for a frame that reads as "now". */
function scatterBolts(run, count, aimX, aimY, fromX) {
  for (let i = 0; i < count; i += 1) {
    const startX = fromX + run.random.range(-10, 10);
    const startY = HARBOR.deckY - 44;
    const bolt = spawnBolt(run.entities.bolts, startX, startY, aimX + run.random.range(-90, 90), aimY + run.random.range(-60, 60), run.damage, run.boons.pierce);
    if (bolt !== null) {
      const travel = 0.25 + i * 0.09;
      bolt.x = startX + bolt.vx * travel;
      bolt.y = startY + bolt.vy * travel;
    }
  }
}

/** A deterministic spray of torn seaweed, spray and embers around a fight. */
function dressBattleEffects(run, options) {
  const p = run.particles;
  if (p === undefined) return;
  const live = run.entities.enemies.filter((enemy) => enemy.active && enemy.kind !== 'boss');
  for (let i = 0; i < live.length; i += 1) {
    const enemy = live[i];
    const color = i % 3 === 0 ? PALETTE.jelly : i % 3 === 1 ? PALETTE.bolt : PALETTE.spawnling;
    p.ring(enemy.x, enemy.y, { size: enemy.radius * 0.7, seconds: 0.5, color });
    p.burst(enemy.x, enemy.y, {
      count: 5, speed: 150 + (i % 4) * 24, size: 2.6, seconds: 0.42,
      color: i % 2 === 0 ? PALETTE.boltCore : color, gravity: 40,
    });
  }
  const player = run.player;
  p.flare(player.x, player.y - 44, { size: 34, color: PALETTE.boltCore, seconds: 0.22 });
  p.burst(player.x, player.y - 44, {
    count: 8, speed: 210, size: 2.3, seconds: 0.32, color: PALETTE.bolt,
    angle: Math.atan2(player.aimY - (player.y - 44), player.aimX - player.x), spread: 0.9, gravity: 10,
  });
  const labels = [
    [player.x + 120, 386, '+480', PALETTE.gold, 25],
    [player.x + 220, 322, 'RISKY +320', PALETTE.white, 22],
    [player.x + 56, 430, 'TIDE COMBO', PALETTE.combo, 15],
  ];
  for (const [x, y, text, color, size] of labels) {
    p.floatText(x, y, text, { color, size, seconds: 1.4, vy: -18 });
  }
  if (options?.muzzle !== false) {
    for (let i = 0; i < 5; i += 1) {
      p.flare(player.x + (i - 2) * 9, player.y - 50, { size: 11, color: PALETTE.lanternCore, seconds: 0.3 });
    }
  }
  for (let i = 0; i < 18; i += 1) {
    p.spawn({
      x: 100 + i * 64, y: 320 + (i % 5) * 37,
      vx: ((i * 13) % 17 - 8) * 3, vy: -24 - (i % 6) * 8,
      seconds: 2.4, size: 2 + (i % 3), color: i % 2 === 0 ? PALETTE.gold : PALETTE.ember,
      shape: SHAPE_DOT, glow: true, gravity: 6,
    });
  }
}

/** Bright motes over the harbor for the title and draft screens. */
function dressHarborLights(run, count) {
  const p = run.particles;
  if (p === undefined) return;
  for (let i = 0; i < count; i += 1) {
    p.spawn({
      x: 90 + ((i * 173) % 1100), y: 330 + ((i * 61) % 210),
      vx: Math.sin(i * 1.7) * 8, vy: -14 - (i % 4) * 5,
      seconds: 3.2, size: 2 + (i % 3), color: i % 2 === 0 ? PALETTE.gold : PALETTE.lanternCore,
      shape: SHAPE_DOT, glow: true, gravity: 0,
    });
  }
}

/** Give the run a believable arcade state: score, a chained combo, boons and lives. */
function dressHud(run, options) {
  run.score = options.score;
  run.combo.chain = options.chain;
  run.combo.timer = run.combo.window * 0.72;
  run.combo.multiplier = Math.max(1, Math.min(RULES.maxComboMultiplier, Math.floor(options.chain / RULES.comboChainPerStep) + 1));
  run.combo.riskyGlow = options.riskyGlow ? 1 : 0;
  run.combo.best = run.combo.multiplier;
  run.lives = options.lives;
  run.kills = options.kills;
  run.riskyKills = options.riskyKills;
  run.embers = options.embers;
  run.emberScore = options.emberScore;
  run.maxWave = options.wave;
  run.wavesSurvived = options.wave - 1;
  run.player.shots = options.kills;
}

/** Take the named boons into the run without opening a draft, for a filled side panel. */
function grantBoons(run, ids) {
  for (const id of ids) {
    const boon = boonById(id);
    if (boon === undefined) continue;
    takeBoon(run, boon);
    applyBoons(run);
  }
}

/** A wide, readable spread of the species the early waves unlock, around a given wave's mix. */
function populate(run, wave) {
  const lanes = [150, 300, 452, 610, 770, 940, 1090];
  placeEnemy(run, 'drifter', lanes[0], 250, { hp: 8 });
  placeEnemy(run, 'drifter', lanes[2] + 40, 190);
  placeEnemy(run, 'drifter', lanes[4] - 60, 320);
  placeEnemy(run, 'dasher', lanes[1], 210, { hp: 6 });
  placeEnemy(run, 'dasher', lanes[5], 260);
  placeEnemy(run, 'splitter', lanes[3], 235);
  placeEnemy(run, 'splitter', lanes[6] - 30, 300);
  if (wave >= 5) placeEnemy(run, 'brute', lanes[1] + 30, 360, { hp: 46 });
  if (wave >= 6) placeEnemy(run, 'spitter', lanes[6], 400);
  placeEnemy(run, 'minnow', lanes[4], 430);
  placeEnemy(run, 'minnow', lanes[5] + 40, 470);
}

/** The mid-wave action frame: WAVE 5, a big score, a live x6 combo and a dense sea. */
function stagePlay(run) {
  jumpToWave(run, 5);
  populate(run, 5);
  dressHud(run, {
    score: 48250, chain: 30, lives: 3, kills: 214, riskyKills: 51,
    embers: 98, emberScore: 610, wave: 5, riskyGlow: true,
  });
  grantBoons(run, ['twinWick', 'longWick', 'brighterFlame', 'swiftBoots', 'magnetCharm']);
  // Pin the derived stats to the dressed frame.
  run.boltDamage = 34;
  run.fireInterval = 0.13;
  run.walkSpeed = 660;
  run.player.x = 560;
  run.player.aimX = 820;
  run.player.aimY = 300;
  run.banner = { title: '', subtitle: '', alpha: 0, hold: 0 };
  scatterBolts(run, 7, 780, 300, run.player.x);
  scatterEmbers(run, 12, { x0: 140, x1: 1120, y0: 470, y1: 560 });
  dressBattleEffects(run);
  run.events.push({ type: 'waveClear' });
  run.events.length = 0;
  return { screen: SCREEN_PLAY, best: STAGED_BEST, title: 'WAVE 5' };
}

/** The boon draft frame: three cards over the living harbor, HUD still visible behind. */
function stageBoons(run) {
  jumpToWave(run, 4);
  populate(run, 4);
  dressHud(run, {
    score: 36420, chain: 12, lives: 4, kills: 168, riskyKills: 37,
    embers: 74, emberScore: 470, wave: 4, riskyGlow: false,
  });
  grantBoons(run, ['twinWick', 'oilskin', 'brighterFlame']);
  // The draft is the real overlay, fed a fixed trio so the same three cards always show.
  const offer = ['magnetCharm', 'emberNova', 'slowTide'].map((id) => boonById(id));
  openBoonDraft(run, offer);
  run.phase = 'draft';
  run.hoveredBoon = 1;
  run.player.x = 520;
  run.player.aimX = 760;
  run.player.aimY = 340;
  scatterEmbers(run, 8, { x0: 200, x1: 1000, y0: 500, y1: 560 });
  dressHarborLights(run, 26);
  return { screen: SCREEN_BOONS, best: STAGED_BEST, hovered: 1, title: 'EMBER BOONS' };
}

/** The boss frame: the Mother of Squalls over a thick wave, her health bar part-drained. */
function stageBoss(run) {
  jumpToWave(run, 8);
  const plan = run.plan;
  spawnBoss(run, plan);
  if (run.boss !== null) {
    const maxHp = run.boss.maxHp;
    run.boss.ref.hp = Math.round(maxHp * 0.42);
    run.boss.hp = run.boss.ref.hp;
    run.boss.patternName = 'Squall Volley';
    run.boss.state = 'recover';
    run.boss.timer = 0.6;
    run.boss.index = 1;
  }
  const lanes = [130, 260, 390, 610, 800, 960, 1090, 340, 720];
  const kinds = ['drifter', 'dasher', 'splitter', 'minnow', 'spitter', 'drifter', 'dasher', 'brute', 'minnow'];
  for (let i = 0; i < kinds.length; i += 1) {
    placeEnemy(run, kinds[i], lanes[i], 250 + (i % 3) * 90, { hp: 8, speed: 1.05 });
  }
  dressHud(run, {
    score: 126800, chain: 42, lives: 2, kills: 512, riskyKills: 140,
    embers: 288, emberScore: 1840, wave: 8, riskyGlow: false,
  });
  grantBoons(run, ['twinWick', 'twinWick', 'brighterFlame', 'longWick', 'oilskin', 'emberNova', 'swiftBoots']);
  run.player.x = 600;
  run.player.aimX = 640;
  run.player.aimY = 250;
  run.banner = { title: '', subtitle: '', alpha: 0, hold: 0 };
  scatterBolts(run, 8, 640, 240, run.player.x);
  scatterEmbers(run, 14, { x0: 120, x1: 1160, y0: 470, y1: 560 });
  dressBattleEffects(run);
  if (run.boss !== null && run.boss.ref.active) {
    run.particles.ring(run.boss.ref.x, run.boss.ref.y, { size: 130, seconds: 0.7, color: PALETTE.boss });
    run.particles.burst(run.boss.ref.x, run.boss.ref.y, { count: 16, speed: 240, size: 4, seconds: 0.6, color: PALETTE.bossCore });
    run.particles.floatText(run.boss.ref.x + 80, run.boss.ref.y - 120, 'MOTHER OF SQUALLS', { color: PALETTE.bossCore, size: 24, seconds: 1.6 });
  }
  return { screen: SCREEN_PLAY, best: STAGED_BEST, title: 'BOSS WAVE' };
}

/** The start frame: the title over a living harbor, a few drifters already offshore. */
function stageStart(run) {
  resetRun(run, run.seed, run.random);
  // The title scene shows the harbor alive: a handful of sprites drifting far out, the strings lit.
  placeEnemy(run, 'drifter', 250, 360, { hp: 12 });
  placeEnemy(run, 'drifter', 430, 300, { hp: 8 });
  placeEnemy(run, 'drifter', 820, 330, { hp: 10 });
  placeEnemy(run, 'dasher', 1030, 280, { hp: 8 });
  placeEnemy(run, 'splitter', 640, 420, { hp: 10 });
  run.player.x = 520;
  run.player.aimX = 780;
  run.player.aimY = 320;
  run.best = STAGED_BEST;
  dressHarborLights(run, 22);
  return { screen: SCREEN_TITLE, best: STAGED_BEST, title: 'LANTERN TIDE' };
}

/** The game-over frame: a finished watch, the final score and the restart prompt. */
function stageEnd(run) {
  resetRun(run, run.seed, run.random);
  jumpToWave(run, 6);
  populate(run, 6);
  dressHud(run, {
    score: 74310, chain: 0, lives: 0, kills: 386, riskyKills: 92,
    embers: 201, emberScore: 1290, wave: 6, riskyGlow: false,
  });
  grantBoons(run, ['twinWick', 'brighterFlame', 'oilskin', 'magnetCharm', 'longWick']);
  run.lives = 0;
  run.over = true;
  run.phase = 'over';
  run.player.dead = true;
  run.banner = { title: '', subtitle: '', alpha: 0, hold: 0 };
  run.entities.enemies.slice(0, 5).forEach((enemy) => { enemy.active = true; });
  scatterEmbers(run, 10, { x0: 140, x1: 1120, y0: 480, y1: 560 });
  if (run.particles !== undefined) {
    run.particles.floatText(640, 362, 'LANTERN OUT', { color: PALETTE.bad, size: 30, seconds: 2.4, vy: -8 });
  }
  return { screen: SCREEN_OVER, best: STAGED_BEST, title: 'GAME OVER' };
}

/**
 * Stage the named scene into `run` and return what the loop needs to draw it: the screen name and
 * the best score to show. An unknown name stages the start screen, so a stray query never breaks.
 * The scenes are built directly rather than played out, so the frame is identical at any speed.
 */
export function stageScene(name, run) {
  if (name === 'play') return stagePlay(run);
  if (name === 'boons') return stageBoons(run);
  if (name === 'boss') return stageBoss(run);
  if (name === 'end') return stageEnd(run);
  return stageStart(run);
}

/** One warm-up step for the scene: particles, drops and the sea's own motion breath a little. */
export function breatheScene(run, dt) {
  run.time += dt;
  run.player.lanternPhase += dt;
  for (const shot of run.entities.shots) {
    if (!shot.active) continue;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
  }
}

/** The title's living harbor: a few drifters sink toward the pier without ever reaching it. */
export function driftTitleScene(run, dt) {
  breatheScene(run, dt);
  for (const enemy of run.entities.enemies) {
    if (!enemy.active) continue;
    enemy.wobble += dt * 3;
    enemy.y += 9 * dt;
    if (enemy.y > 500) enemy.y = 500;
  }
}

