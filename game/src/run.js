// run.js — the run: one keeper's watch from the title screen to game over. It owns the score,
// lives, the Tide Combo, the Ember Boons, the wave director and every collision, and it steps one
// fixed frame at a time. Rendering, input and audio are handed in, so this file is the rules only.
//
// The systems it composes, each named on the HUD:
//   Tide Combo   kills chain a x1..x8 multiplier that decays; a kill inside the risky radius pays more.
//   Ember Boons  a 1-of-3 draft between waves; each boon stacks and is listed in the side panel.
//   Waves        twelve planned waves, a boss every fourth, then an endless tail.
//   Embers       currency dropped by kills, banked for score, plus hearts and oil drums.

import {
  BOLT, EMBER_PICKUP, ENEMY_KINDS, FIELD, HARBOR, LIVES, PLAYER, RULES,
} from './config.js';
import { createEntities, countActive, damageEnemy, DROP_EMBER, DROP_HEART, DROP_OIL, ENEMY_AT_PIER, ENEMY_WANTS_SHOT, emberColor, freeSlot, spawnBolt, spawnBossVolley, spawnDrop, spawnEnemy, spawnEnemyShot, stepEnemy, stepProjectile } from './entities.js';
import { createBoons, draftBoons, takeBoon } from './boons.js';
import { createWaveDirector, inCampaign, isBossWave, planWave, waveIntensity, waveTagline } from './waves.js';

/** How long the wave-start banner stays fully up and how long it takes to fade, in seconds. */
const BANNER_HOLD = 1.5;
const BANNER_FADE = 0.7;
/** How long the wave-clear pause lasts before the draft appears, and the draft's own grace. */
const CLEAR_DELAY = 0.9;
/** The pier line enemies stop at, and the keeper's hurt box radius. */
const KEEPER_RADIUS = 20;
const RISKY_BONUS_SCORE = 25;

/** A fresh run object at wave 1, before any wave is planned. */
export function createRun(seed, random) {
  const entities = createEntities();
  const boons = createBoons();
  const player = createPlayerState();
  const run = {
    seed,
    random,
    entities,
    player,
    boons,
    score: 0,
    best: 0,
    lives: LIVES,
    wave: 1,
    maxWave: 1,
    kills: 0,
    riskyKills: 0,
    embers: 0,
    emberScore: 0,
    wavesSurvived: 0,
    endless: false,
    over: false,
    fireInterval: RULES.startFireCooldown,
    boltDamage: RULES.startBoltDamage,
    walkSpeed: RULES.startSpeed,
    enemySpeedFactor: 1,
    director: null,
    boss: null,
    combo: { multiplier: 1, chain: 0, timer: 0, window: RULES.comboDecaySeconds, riskyGlow: 0, best: 1 },
    banner: { title: '', subtitle: '', alpha: 0, hold: 0 },
    phase: 'ready',
    clearTimer: 0,
    waveKills: 0,
    waveTotal: 0,
    screenshake: 0,
    waveCaption: '',
    waveTagTint: '#ffd479',
    time: 0,
    events: [],
    novaFlash: 0,
    offer: [],
    offerRandom: null,
    hoveredBoon: -1,
    lastKillDistance: 0,
  };
  return run;
}

/** The keeper's body and the run's own player fields (shields live on the boons, mirrored here). */
function createPlayerState() {
  return {
    x: FIELD.width / 2,
    y: PLAYER.feetY,
    facing: 1,
    aimX: FIELD.width / 2,
    aimY: HARBOR.seaTopY,
    cooldown: 0,
    invulnerable: 0,
    knockback: 0,
    hurtFlash: 0,
    lanternPhase: 0,
    walking: 0,
    nova: 0,
    novaReady: RULES.novaPeriod,
    dead: false,
    shots: 0,
    shields: 0,
  };
}

/** Wipe every pool and the run's counters for a fresh attempt, keeping seed, best and the audio. */
export function resetRun(run, seed, random) {
  run.seed = seed;
  run.random = random;
  run.entities.enemies.forEach((e) => { e.active = false; });
  run.entities.bolts.forEach((e) => { e.active = false; });
  run.entities.shots.forEach((e) => { e.active = false; });
  run.entities.drops.forEach((e) => { e.active = false; });
  const fresh = createBoons();
  for (const key of Object.keys(fresh)) run.boons[key] = fresh[key];
  Object.assign(run.player, createPlayerState());
  run.score = 0;
  run.lives = LIVES;
  run.wave = 1;
  run.maxWave = 1;
  run.kills = 0;
  run.riskyKills = 0;
  run.embers = 0;
  run.emberScore = 0;
  run.wavesSurvived = 0;
  run.endless = false;
  run.over = false;
  run.fireInterval = RULES.startFireCooldown;
  run.boltDamage = RULES.startBoltDamage;
  run.walkSpeed = RULES.startSpeed;
  run.enemySpeedFactor = 1;
  run.director = null;
  run.boss = null;
  run.combo = { multiplier: 1, chain: 0, timer: 0, window: RULES.comboDecaySeconds, riskyGlow: 0, best: 1 };
  run.banner = { title: '', subtitle: '', alpha: 0, hold: 0 };
  run.phase = 'ready';
  run.clearTimer = 0;
  run.waveKills = 0;
  run.waveTotal = 0;
  run.screenshake = 0;
  run.waveCaption = '';
  run.novaFlash = 0;
  run.offer = [];
  run.hoveredBoon = -1;
  run.time = 0;
  run.events.length = 0;
}

/** Start a fresh run: wipe it and begin wave 1. */
export function newGame(run) {
  resetRun(run, run.seed, run.random);
  startWave(run, 1);
  return run;
}

/** Skip straight to `wave` for a staged scene: start that wave with no draft in the way. */
export function jumpToWave(run, wave) {
  run.boss = null;
  run.entities.enemies.forEach((e) => { e.active = false; });
  run.entities.shots.forEach((e) => { e.active = false; });
  run.entities.bolts.forEach((e) => { e.active = false; });
  run.entities.drops.forEach((e) => { e.active = false; });
  run.combo = { multiplier: 1, chain: 0, timer: 0, window: RULES.comboDecaySeconds, riskyGlow: 0, best: 1 };
  startWave(run, wave);
}

/** Expose the kill path to staged scenes, which pre-seed kills to reach a HUD state honestly. */
export function stageKill(run, enemy, viaBolt = true) {
  killEnemy(run, enemy, viaBolt);
}

/** Begin wave `number`: plan it, show the banner, and start the director's clock. */
export function startWave(run, number) {
  run.wave = number;
  run.endless = !inCampaign(number);
  run.maxWave = Math.max(run.maxWave, number);
  const plan = planWave(number, run.random);
  run.plan = plan;
  run.director = createWaveDirector(plan, run.random);
  run.waveKills = 0;
  run.waveTotal = plan.events.length + (plan.boss ? 1 : 0);
  run.phase = 'wave';
  run.banner = {
    title: plan.boss ? 'BOSS WAVE' : `WAVE ${number}`,
    subtitle: plan.boss ? `${ENEMY_KINDS.boss.name} · ${waveTagline(number)}` : waveTagline(number),
    alpha: 1,
    hold: BANNER_HOLD,
  };
  run.waveCaption = plan.boss ? ENEMY_KINDS.boss.name : waveTagline(number);
  run.waveTagTint = plan.boss ? '#ff7a5c' : '#ffd479';
  run.entities.shots.forEach((shot) => { shot.active = false; });
  if (plan.boss) spawnBoss(run, plan);
  return plan;
}

/** Put the Mother of Squalls on the field with her plan's hit points and pattern list. */
export function spawnBoss(run, plan) {
  const enemy = spawnEnemy(run.entities.enemies, 'boss', FIELD.width / 2, plan.bossPlan.startY, {
    tier: plan.intensity.tier,
    speedScale: plan.intensity.speed,
    targetY: plan.bossPlan.holdY,
    random: run.random.next,
  });
  if (enemy === null) return;
  enemy.maxHp = plan.bossPlan.hp;
  enemy.hp = enemy.maxHp;
  enemy.cooldown = 2.2;
  enemy.patternIndex = 0;
  enemy.patternName = '';
  enemy.patternTelegraph = 0;
  run.boss = {
    ref: enemy,
    name: plan.bossPlan.name,
    hp: enemy.hp,
    maxHp: enemy.maxHp,
    patternName: 'gathering the squall',
    patterns: plan.bossPlan.patterns,
    patternCount: plan.bossPlan.patternCount,
    index: 0,
    state: 'entering',
    timer: 0,
  };
  run.events.push('boss');
}

/**
 * Open the Ember Boons draft. `forced` is a list of boon objects to offer instead of a fresh draft,
 * which the staged boons scene uses to show the same three cards every time; normal play drafts
 * from the run's own generator.
 */
export function openBoonDraft(run, forced = null) {
  run.phase = 'draft';
  run.hoveredBoon = -1;
  run.offer = forced === null ? draftBoons(run.boons, run.random) : forced.map((boon) => ({ ...boon }));
  for (const boon of run.offer) {
    boon.preview = previewBoon(run.boons, boon);
  }
}

/** What a boon's effect line will be, computed on a throwaway copy so the card is honest. */
function previewBoon(state, boon) {
  const copy = { ...state, taken: state.taken.slice() };
  return boon.apply(copy);
}

/** Take the boon in `slot` (0..2) and start the next wave. Returns the boon, or null. */
export function chooseBoon(run, slot) {
  if (run.phase !== 'draft') return null;
  const boon = run.offer[slot];
  if (boon === undefined) return null;
  const effect = takeBoon(run, boon);
  applyBoons(run);
  run.phase = 'between';
  run.events.push({ type: 'boon', name: boon.name, effect, slot });
  startWave(run, run.wave + 1);
  return boon;
}

/** Recompute every derived stat from the boons: the one place boons change the keeper. */
export function applyBoons(run) {
  const boons = run.boons;
  run.boltDamage = RULES.startBoltDamage + boons.damageBonus;
  run.fireInterval = Math.max(RULES.minFireCooldown, RULES.startFireCooldown * boons.cooldownFactor);
  run.walkSpeed = RULES.startSpeed + boons.speedBonus;
  // The renderer reads the keeper, not the boon state, so mirror the shield ring onto the body.
  run.player.shields = boons.shields;
  // Slow Tide scales the whole storm from one factor, applied on every enemy step.
  run.enemySpeedFactor = boons.slowFactor;
  // A boon never heals or resets lives: it only keeps the count inside the display's cap.
  run.lives = Math.min(run.lives, RULES.maxLives);
  if (boons.novaPeriod > 0) {
    run.player.novaReady = Math.min(run.player.novaReady, boons.novaPeriod);
  }
}

/**
 * Advance the run by one fixed step. `intent` is `{ move: -1|0|1, fire: boolean, aimX, aimY }`
 * from input (all zero when a staged scene or the title runs the world). Returns the run.
 */
export function stepRun(run, dt, intent) {
  run.time += dt;
  if (run.phase === 'over') {
    updateCombo(run, dt);
    return run;
  }
  updateBanner(run, dt);
  if (run.screenshake > 0) run.screenshake = Math.max(0, run.screenshake - dt * 26);
  if (run.phase === 'wave' || run.phase === 'between') {
    const move = intent?.move ?? 0;
    updatePlayer(run, dt, move, intent);
    for (const enemy of run.entities.enemies) {
      if (enemy.active) enemy.speedScale = (enemy.baseSpeedScale ?? 1) * run.enemySpeedFactor;
    }
    updateWave(run, dt);
  } else if (run.phase === 'clearing') {
    updatePlayer(run, dt, 0, intent);
    updateClear(run, dt);
  } else if (run.phase === 'draft') {
    run.player.lanternPhase += dt;
  }
  if (run.phase !== 'draft') {
    updateCombo(run, dt);
    updateNova(run, dt);
    updateBolts(run, dt);
    updateShots(run, dt);
    updateEnemies(run, dt);
    updateDrops(run, dt);
  }
  return run;
}

function updateBanner(run, dt) {
  const banner = run.banner;
  if (banner.hold > 0) {
    banner.hold -= dt;
  } else if (banner.alpha > 0) {
    banner.alpha = Math.max(0, banner.alpha - dt / BANNER_FADE);
  }
}

/** The keeper: walk the pier, aim at the pointer, fire on hold, flash and blink when hurt. */
function updatePlayer(run, dt, move, intent) {
  const player = run.player;
  player.lanternPhase += dt;
  if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
  if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.6);
  if (player.knockback !== 0) {
    player.x += player.knockback * dt * 6;
    player.knockback *= Math.pow(0.82, dt * 60);
    if (Math.abs(player.knockback) < 2) player.knockback = 0;
  }
  const speed = run.walkSpeed;
  player.x += move * speed * dt;
  if (move !== 0) {
    player.walking += dt * 60 * move;
    player.facing = move;
  }
  player.x = Math.max(PLAYER.xMin, Math.min(PLAYER.xMax, player.x));
  player.aimX = intent?.aimX ?? player.aimX;
  player.aimY = intent?.aimY ?? player.aimY;
  player.cooldown -= dt;
  if (intent?.fire && player.cooldown <= 0 && run.phase === 'wave') {
    fireBolts(run);
    player.cooldown = run.fireInterval;
  }
}

/** Fire one ember bolt per point of Twin Wick, fanned across a small spread. */
function fireBolts(run) {
  const player = run.player;
  const count = 1 + run.boons.multishot;
  const aimAngle = Math.atan2(player.aimY - (player.y - 44), player.aimX - player.x);
  const spread = count > 1 ? 0.11 * (count - 1) : 0;
  const muzzleX = player.x;
  const muzzleY = player.y - 44;
  for (let i = 0; i < count; i += 1) {
    const angle = aimAngle + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread * 2);
    const bolt = spawnBolt(run.entities.bolts, muzzleX, muzzleY, muzzleX + Math.cos(angle) * 100, muzzleY + Math.sin(angle) * 100, run.boltDamage, run.boons.pierce);
    if (bolt !== null) bolt.radius = BOLT.radius + (run.boons.damageBonus > 16 ? 1 : 0);
  }
  player.shots += 1;
  run.events.push({ type: 'fire', x: muzzleX, y: muzzleY });
}

/** Drain the director's plan and spawn what is due; move the boss through her patterns. */
function updateWave(run, dt) {
  if (run.phase !== 'wave' || run.director === null) return;
  const due = run.director.step(dt);
  for (const event of due) {
    if (event.boss) continue;
    spawnEnemy(run.entities.enemies, event.kind, event.x, -40 - run.random.range(0, 120), {
      speedScale: event.speed,
      tier: event.tier,
      targetY: HARBOR.deckY - (ENEMY_KINDS[event.kind]?.radius ?? 24) - 8,
      random: run.random.next,
    });
  }
  if (run.boss) updateBoss(run, dt);
  // The wave clears once the plan is spent and nothing is left alive.
  if (run.director !== null && run.director.finished && countActive(run.entities.enemies) === 0 && run.phase === 'wave') {
    clearWave(run);
  }
}

/** The Mother of Squalls' attack cycle: telegraph, act, recover, next pattern. */
function updateBoss(run, dt) {
  const boss = run.boss;
  const enemy = boss.ref;
  if (!enemy.active) {
    run.boss = null;
    if (run.director) run.director.markBossDead();
    return;
  }
  boss.hp = Math.max(0, enemy.hp);
  if (run.phase !== 'wave') return;
  if (enemy.y < (enemy.targetY ?? 360) - 24) return;
  boss.timer -= dt;
  if (boss.state === 'entering' && enemy.y >= (boss.ref.targetY ?? 360) - 20) {
    boss.state = 'idle';
    boss.timer = 1.4;
    boss.patternName = 'the squall gathers';
  }
  if (boss.timer > 0) return;
  if (boss.state === 'telegraph') {
    boss.state = 'act';
    boss.timer = 0.1;
    run.events.push({ type: 'bossAct', pattern: boss.patternName });
    enactBossPattern(run, boss);
  } else {
    const pattern = boss.patterns[boss.index % boss.patternCount];
    boss.index += 1;
    boss.patternName = pattern.name;
    boss.state = 'telegraph';
    boss.timer = pattern.telegraph;
    enemy.telegraph = pattern.telegraph;
    run.events.push({ type: 'bossTelegraph', pattern: pattern.name });
  }
}

/** Fire the boss's chosen attack: a volley, a spawn spray, a rush, or a ring of globs. */
function enactBossPattern(run, boss) {
  const enemy = boss.ref;
  const pattern = boss.patterns[(boss.index - 1) % boss.patternCount];
  boss.state = 'recover';
  boss.timer = pattern.recover;
  enemy.telegraph = 0;
  if (pattern.id === 'squallVolley') {
    spawnBossVolley(run.entities.shots, enemy.x, enemy.y + 40, pattern.shots, pattern.spread, run.player.x, run.player.y - 30);
    run.screenshake = Math.max(run.screenshake, 5);
    run.events.push({ type: 'bossVolley' });
  } else if (pattern.id === 'spawnSpray') {
    for (let i = 0; i < pattern.spawns; i += 1) {
      spawnEnemy(run.entities.enemies, pattern.kind, enemy.x + (i - 1) * 100, enemy.y + 60, { speedScale: 1.2, targetY: HARBOR.deckY - 20, random: run.random.next });
    }
    run.events.push({ type: 'bossSpawn' });
  } else if (pattern.id === 'tideRush') {
    for (let i = 0; i < pattern.spawns; i += 1) {
      spawnEnemy(run.entities.enemies, 'dasher', enemy.x + (i === 0 ? -160 : 160), enemy.y + 40, { speedScale: 1.3, targetY: HARBOR.deckY - 20, random: run.random.next });
    }
    run.events.push({ type: 'bossRush' });
  } else if (pattern.id === 'gloomRing') {
    spawnBossVolley(run.entities.shots, enemy.x, enemy.y, pattern.shots, Math.PI * 2, run.player.x, run.player.y);
    run.screenshake = Math.max(run.screenshake, 7);
    run.events.push({ type: 'bossRing' });
  }
}

/** End of a wave: bank the clear bonus, pause a beat, then offer the boons. */
function clearWave(run) {
  if (run.phase !== 'wave') return;
  run.phase = 'clearing';
  run.clearTimer = CLEAR_DELAY;
  run.wavesSurvived += 1;
  const bonus = RULES.waveClearBonus + run.wave * 50 + run.lives * RULES.lifeBonusPerWave;
  run.score += bonus;
  run.emberScore += 0;
  run.events.push({ type: 'waveClear', bonus });
  run.banner = { title: 'WAVE CLEAR', subtitle: `+${bonus.toLocaleString('en-US')} for holding the pier`, alpha: 1, hold: 0.9 };
  run.screenshake = Math.max(run.screenshake, 3);
}

/** The beat between the last kill and the draft: collect stragglers, then open the cards. */
function updateClear(run, dt) {
  run.clearTimer -= dt;
  if (run.clearTimer <= 0 && run.phase === 'clearing') {
    openBoonDraft(run);
  }
}

/** The Tide Combo: chain rises with kills, pays a multiplier and decays when the chain lapses. */
function updateCombo(run, dt) {
  const combo = run.combo;
  if (combo.riskyGlow > 0) combo.riskyGlow = Math.max(0, combo.riskyGlow - dt * 3);
  if (combo.chain <= 0) {
    combo.multiplier = 1;
    comboTimerIdle(run, dt);
    return;
  }
  combo.timer -= dt;
  if (combo.timer <= 0) {
    combo.chain = Math.max(0, combo.chain - RULES.comboDecayRate);
    combo.timer = combo.window * 0.6;
    if (combo.chain === 0) combo.multiplier = 1;
    else combo.multiplier = Math.max(1, Math.min(RULES.maxComboMultiplier, Math.floor(combo.chain / RULES.comboChainPerStep) + 1));
  }
}

/** With no chain, hold the meter's bar empty rather than counting a timer that means nothing. */
function comboTimerIdle(run) {
  run.combo.timer = 0;
}

/** Add a kill to the chain and pay it through the multiplier; `distance` is how close the kill was. */
function creditKill(run, enemy, distance, options = {}) {
  const combo = run.combo;
  const risky = distance <= RULES.riskyRadius;
  const chainGain = risky ? 2 : 1;
  combo.chain = Math.min(99, combo.chain + chainGain);
  combo.timer = combo.window;
  combo.multiplier = Math.max(1, Math.min(RULES.maxComboMultiplier, Math.floor(combo.chain / RULES.comboChainPerStep) + 1));
  combo.best = Math.max(combo.best, combo.multiplier);
  if (risky) combo.riskyGlow = 1;
  const base = enemy.score + (options.bonus ?? 0) + (risky ? RISKY_BONUS_SCORE : 0);
  const points = Math.round(base * combo.multiplier * (risky ? RULES.riskyMultiplier : 1));
  run.score += points;
  run.kills += 1;
  run.waveKills += 1;
  if (risky) run.riskyKills += 1;
  run.events.push({ type: 'combo', chain: combo.chain, risky });
  return points;
}

/** Advance every ember bolt and resolve what it hits: enemies, then the sea's edge. */
function updateBolts(run, dt) {
  const bolts = run.entities.bolts;
  for (let i = 0; i < bolts.length; i += 1) {
    const bolt = bolts[i];
    if (!bolt.active) continue;
    stepProjectile(bolt, dt);
    if (!bolt.active) continue;
    const enemies = run.entities.enemies;
    for (let j = 0; j < enemies.length; j += 1) {
      const enemy = enemies[j];
      if (!enemy.active) continue;
      if (Math.hypot(bolt.x - enemy.x, bolt.y - enemy.y) > enemy.radius + bolt.radius) continue;
      const front = enemy.y < bolt.y - enemy.radius * 0.4;
      const killed = damageEnemy(enemy, bolt.damage, bolt.x, { knockback: BOLT.knockback * 0.4, fromFront: front });
      run.events.push({ type: 'hit', x: bolt.x, y: bolt.y, killed });
      if (bolt.pierce > 0) {
        bolt.pierce -= 1;
        // Step the bolt past the body it just pierced so the same enemy is not hit again next frame.
        const speed = Math.hypot(bolt.vx, bolt.vy) || 1;
        bolt.x += (bolt.vx / speed) * (enemy.radius + bolt.radius + 4);
        bolt.y += (bolt.vy / speed) * (enemy.radius + bolt.radius + 4);
      } else {
        bolt.active = false;
      }
      if (killed) killEnemy(run, enemy, true);
      if (!bolt.active) break;
    }
  }
}

/** Advance enemy globs; a glob that touches the keeper costs a life. */
function updateShots(run, dt) {
  const shots = run.entities.shots;
  const player = run.player;
  for (let i = 0; i < shots.length; i += 1) {
    const shot = shots[i];
    if (!shot.active) continue;
    stepProjectile(shot, dt);
    if (!shot.active) continue;
    if (player.invulnerable > 0) continue;
    if (Math.hypot(shot.x - player.x, shot.y - (player.y - 40)) < KEEPER_RADIUS + shot.radius) {
      shot.active = false;
      hurtKeeper(run, shot.x);
    }
  }
}

/** Advance every storm sprite: their patterns, their landings, their contact with the keeper. */
function updateEnemies(run, dt) {
  const enemies = run.entities.enemies;
  const player = run.player;
  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy.active) continue;
    const events = stepEnemy(enemy, dt, player);
    if (events & ENEMY_WANTS_SHOT) {
      if (enemy.kind === 'spitter') {
        spawnEnemyShot(run.entities.shots, enemy.x, enemy.y, player.x, player.y - 34);
      }
      // The boss's volley is driven by the boss cycle in updateBoss, not here.
    }
    if (events & ENEMY_AT_PIER) {
      // A storm sprite on the pier is spent against the keeper: it bursts and costs a life if it
      // reaches the keeper, but a close burst is also the chance for a risky kill.
      enemy.y = enemy.targetY;
    }
    if (Math.hypot(enemy.x - player.x, enemy.y - (player.y - 36)) < enemy.radius + KEEPER_RADIUS) {
      if (player.invulnerable <= 0) hurtKeeper(run, enemy.x);
      crashEnemy(run, enemy);
    }
    // Sea sprites that run off the side of the world are retired so the pool never leaks.
    if (enemy.x < -140 || enemy.x > FIELD.width + 140) enemy.active = false;
  }
}

/** A storm sprite is destroyed: score, a drop, and the kill burst. */
function killEnemy(run, enemy, viaBolt) {
  if (!enemy.active) return;
  enemy.active = false;
  const player = run.player;
  const distance = Math.hypot(enemy.x - player.x, enemy.y - (player.y - 36));
  let bonus = 0;
  if (enemy.kind === 'minnow') bonus = 10;
  const points = creditKill(run, enemy, distance);
  run.lastKillDistance = distance;
  run.events.push({ type: 'kill', x: enemy.x, y: enemy.y, kind: enemy.kind, points, risky: distance <= RULES.riskyRadius, viaBolt });
  dropLoot(run, enemy, distance);
  if (enemy.kind === 'splitter' && enemy.splitInto > 0) {
    for (let i = 0; i < enemy.splitInto; i += 1) {
      const child = spawnEnemy(run.entities.enemies, 'minnow', enemy.x + (i === 0 ? -24 : 24), enemy.y, {
        speedScale: 1.2 + run.wave * 0.01,
        tier: Math.max(1, Math.floor(run.wave / 4)),
        targetY: HARBOR.deckY - 18,
        random: run.random.next,
      });
      if (child !== null) child.vx = (i === 0 ? -1 : 1) * 60;
    }
    run.events.push({ type: 'split', x: enemy.x, y: enemy.y });
  }
  if (enemy.kind === 'boss') {
    run.boss = null;
    if (run.director) run.director.markBossDead();
    run.screenshake = Math.max(run.screenshake, 14);
    run.events.push({ type: 'bossDown' });
  }
}

/** A storm sprite spent against the keeper: it bursts, but pays nothing and drops nothing. */
function crashEnemy(run, enemy) {
  if (!enemy.active) return;
  enemy.active = false;
  run.events.push({ type: 'crash', x: enemy.x, y: enemy.y, kind: enemy.kind });
  if (enemy.kind === 'boss') {
    run.boss = null;
    if (run.director) run.director.markBossDead();
  }
}

/** Decide what an enemy leaves behind: embers almost always, hearts and oil rarely. */
function dropLoot(run, enemy, distance) {
  const stats = ENEMY_KINDS[enemy.kind] ?? ENEMY_KINDS.drifter;
  const drops = run.entities.drops;
  const risky = distance <= RULES.riskyRadius;
  if (enemy.kind === 'boss') {
    for (let i = 0; i < 16; i += 1) spawnDrop(drops, DROP_EMBER, enemy.x + run.random.range(-90, 90), enemy.y + run.random.range(-20, 40), 15, run.random.next);
    spawnDrop(drops, DROP_HEART, enemy.x, enemy.y + 20, 1, run.random.next);
    spawnDrop(drops, DROP_OIL, enemy.x + 40, enemy.y + 20, 1, run.random.next);
    return;
  }
  if (run.random.chance(stats.dropChance ?? 0.5)) {
    const value = enemy.kind === 'brute' ? 15 : enemy.kind === 'minnow' ? 3 : 5;
    spawnDrop(drops, DROP_EMBER, enemy.x, enemy.y, value, run.random.next);
  }
  if (risky && run.random.chance(0.28)) {
    spawnDrop(drops, DROP_EMBER, enemy.x + 10, enemy.y + 8, 10, run.random.next);
  }
  if (run.random.chance(0.045)) spawnDrop(drops, DROP_HEART, enemy.x, enemy.y, 1, run.random.next);
  else if (run.random.chance(0.06)) spawnDrop(drops, DROP_OIL, enemy.x, enemy.y, 1, run.random.next);
}

/** Embers drift and are drawn toward a magnetised keeper; touching one banks it. */
function updateDrops(run, dt) {
  const drops = run.entities.drops;
  const player = run.player;
  const magnetRadius = EMBER_PICKUP.magnetRadius + run.boons.magnetRadius;
  for (let i = 0; i < drops.length; i += 1) {
    const drop = drops[i];
    if (!drop.active) continue;
    drop.life -= dt;
    if (drop.life <= 0) {
      drop.active = false;
      continue;
    }
    drop.bob += dt;
    // Pop out of the storm sprite, arc under gravity, and settle on the pier deck.
    drop.vy += 520 * dt;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
    if (drop.y > HARBOR.deckY - 18) {
      drop.y = HARBOR.deckY - 18;
      drop.vy *= -0.35;
      drop.vx *= 0.7;
      drop.landed = true;
    }
    drop.x = Math.max(20, Math.min(FIELD.width - 20, drop.x));
    const dx = player.x - drop.x;
    const dy = (player.y - 30) - drop.y;
    const distance = Math.hypot(dx, dy);
    if (run.boons.magnetHome || distance <= magnetRadius) {
      if (distance < 680) {
        const pull = EMBER_PICKUP.magnetPull * (run.boons.magnetHome ? 1.5 : 1);
        drop.x += (dx / (distance || 1)) * pull * dt;
        drop.y += (dy / (distance || 1)) * pull * dt;
      }
    }
    if (distance < 34) {
      collectDrop(run, drop);
    }
  }
}

/** Bank a drop: an ember pays score, a heart a life, an oil drum heals the lantern. */
function collectDrop(run, drop) {
  drop.active = false;
  if (drop.kind === DROP_EMBER) {
    run.embers += 1;
    const value = drop.value;
    run.emberScore += value;
    run.score += value;
    run.events.push({ type: 'ember', x: drop.x, y: drop.y, value });
  } else if (drop.kind === DROP_HEART) {
    if (run.lives < RULES.maxLives) {
      run.lives += 1;
      run.events.push({ type: 'heart', x: drop.x, y: drop.y });
    } else {
      run.score += 250;
      run.events.push({ type: 'ember', x: drop.x, y: drop.y, value: 250 });
    }
  } else if (drop.kind === DROP_OIL) {
    run.boons.shields = Math.min(5, run.boons.shields + 1);
    run.player.shields = run.boons.shields;
    run.events.push({ type: 'oil', x: drop.x, y: drop.y });
  }
}

/** A storm sprite or glob reaches the keeper: spend a shield, else a life, then blink. */
function hurtKeeper(run, fromX) {
  const player = run.player;
  if (player.invulnerable > 0 || run.phase === 'over') return;
  const direction = Math.sign(player.x - fromX) || 1;
  player.invulnerable = RULES.invulnerableSeconds + run.boons.wardBonus;
  player.hurtFlash = 1;
  player.knockback = direction * PLAYER.knockback;
  run.combo.chain = 0;
  run.combo.multiplier = 1;
  run.combo.timer = 0;
  run.screenshake = Math.max(run.screenshake, 9);
  if (run.boons.shields > 0) {
    run.boons.shields -= 1;
    run.player.shields = run.boons.shields;
    run.events.push({ type: 'shieldBreak', x: player.x, y: player.y - 40 });
    return;
  }
  run.lives -= 1;
  run.events.push({ type: 'hurt', x: player.x, y: player.y - 40, lives: run.lives });
  if (run.lives <= 0) {
    run.lives = 0;
    run.over = true;
    run.phase = 'over';
    run.player.dead = true;
    run.events.push({ type: 'gameover', score: run.score });
  }
}

/** The Ember Nova boon: every period a ring of flame burns every sprite near the keeper. */
function updateNova(run, dt) {
  const player = run.player;
  if (run.boons.novaPeriod > 0 && run.phase === 'wave') {
    player.novaReady -= dt;
    if (player.novaReady <= 0) {
      player.novaReady = run.boons.novaPeriod;
      fireNova(run);
    }
  }
  if (player.nova > 0) player.nova = Math.max(0, player.nova - dt * 2.6);
  if (run.novaFlash > 0) run.novaFlash = Math.max(0, run.novaFlash - dt * 2.2);
}

/** Detonate an ember nova: damage and knock back everything in the ring. */
function fireNova(run) {
  const player = run.player;
  player.nova = 1;
  run.novaFlash = 1;
  run.screenshake = Math.max(run.screenshake, 6);
  run.events.push({ type: 'nova', x: player.x, y: player.y - 40 });
  const enemies = run.entities.enemies;
  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy.active) continue;
    if (Math.hypot(enemy.x - player.x, enemy.y - (player.y - 40)) > RULES.novaRadius + enemy.radius) continue;
    const killed = damageEnemy(enemy, RULES.novaDamage, player.x, { knockback: 240 });
    if (killed) killEnemy(run, enemy, false);
  }
}

/** Clear per-frame presentation events once the main loop has consumed them for sound and sparks. */
export function drainEvents(run) {
  const list = run.events.slice();
  run.events.length = 0;
  return list;
}

/** The world's own "is anything left" check, for a staged scene's autoplay. */
export function enemiesRemaining(run) {
  return countActive(run.entities.enemies);
}

/** A drop's display colour, exposed so the renderer and the HUD agree. */
export { emberColor };
