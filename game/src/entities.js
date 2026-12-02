// entities.js — the moving cast: the lantern keeper, ember bolts, storm sprites, embers and drops.
//
// Each entity is a plain object drawn from a pool: `createEntities` builds the pools once and the
// world spawns, updates and retires them. An entity carries only state and its own step function;
// nothing here draws, reads input or knows what a wave is, so one job each and no cycles.

import {
  BOLT, EMBER_PICKUP, ENEMY_KINDS, ENEMY_PROJECTILE, FIELD, HARBOR, PALETTE, PLAYER, RULES,
} from './config.js';

export const SIDE_PIER = 'pier';
export const SIDE_SEA = 'sea';

/** An enemy's behavior state: drifting in, winding up, dashing, holding, dead. */
export const STATE_DRIFT = 'drift';
export const STATE_TELEGRAPH = 'telegraph';
export const STATE_DASH = 'dash';
export const STATE_HOLD = 'hold';
export const STATE_SPIT = 'spit';
export const STATE_STAGGER = 'stagger';

const ENEMY_CAP = 160;
const BOLT_CAP = 120;
const ENEMY_SHOT_CAP = 90;
const EMBER_CAP = 150;
const DROP_CAP = 24;

/** The pickup kinds an enemy can drop: an ember, a heart that restores a life, an oil drum that heals. */
export const DROP_EMBER = 'ember';
export const DROP_HEART = 'heart';
export const DROP_OIL = 'oil';

/** The lantern keeper: walks the pier, aims at the mouse, fires ember bolts. */
export function createPlayer() {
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
  };
}

/** A storm sprite: one object per pool slot, with the fields its species uses. */
function blankEnemy() {
  return {
    active: false, kind: 'drifter', name: '', x: 0, y: 0, vx: 0, vy: 0, hp: 0, maxHp: 0,
    radius: 20, score: 0, side: SIDE_SEA, state: STATE_DRIFT, age: 0, stateTime: 0,
    hitFlash: 0, telegraph: 0, cooldown: 0, sway: 0, swayPhase: 0, spawnY: 0, targetY: 0,
    splitInto: 0, armorFront: 0, holdY: 0, spin: 0, wobble: 0, contactDamage: 1,
    speedScale: 1, baseSpeedScale: 1,
  };
}

/** A bolt or enemy glob in flight. */
function blankProjectile(friendly) {
  return {
    active: false, friendly, x: 0, y: 0, vx: 0, vy: 0, radius: 6, damage: 0, pierce: 0,
    life: 0, hit: null, glow: 0, spin: 0,
  };
}

/** A dropped pickup: an ember, a heart or an oil drum. */
function blankDrop() {
  return {
    active: false, kind: DROP_EMBER, x: 0, y: 0, vx: 0, vy: 0, radius: EMBER_PICKUP.radius,
    life: 0, value: 0, bob: 0, magnet: false, landed: false,
  };
}

/** Build every pool once: enemies, bolts, enemy shots, drops. */
export function createEntities() {
  const enemies = [];
  for (let i = 0; i < ENEMY_CAP; i += 1) enemies.push(blankEnemy());
  const bolts = [];
  for (let i = 0; i < BOLT_CAP; i += 1) bolts.push(blankProjectile(true));
  const shots = [];
  for (let i = 0; i < ENEMY_SHOT_CAP; i += 1) shots.push(blankProjectile(false));
  const drops = [];
  for (let i = 0; i < DROP_CAP; i += 1) drops.push(blankDrop());
  return { enemies, bolts, shots, drops };
}

/** The first inactive slot of `pool`, or null when it is full. */
export function freeSlot(pool) {
  for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
  return null;
}

/** How many of `pool` are active. */
export function countActive(pool) {
  let n = 0;
  for (let i = 0; i < pool.length; i += 1) if (pool[i].active) n += 1;
  return n;
}

/**
 * Wake one storm sprite of `kind` at (x, y), scaled for the wave: `tier` raises hit points a little
 * beyond the species base and `elite` marks a tougher variant for a later wave. Returns the enemy,
 * or null when the pool is full.
 */
export function spawnEnemy(pool, kind, x, y, options = {}) {
  const stats = ENEMY_KINDS[kind] ?? ENEMY_KINDS.drifter;
  const random = options.random ?? Math.random;
  const enemy = freeSlot(pool);
  if (enemy === null) return null;
  const tier = options.tier ?? 1;
  const hpScale = 1 + (tier - 1) * 0.14;
  enemy.active = true;
  enemy.kind = kind in ENEMY_KINDS ? kind : 'drifter';
  enemy.name = stats.name;
  enemy.x = x;
  enemy.y = y;
  enemy.vx = options.vx ?? 0;
  enemy.vy = options.vy ?? 0;
  enemy.maxHp = Math.round(stats.hp * hpScale);
  enemy.hp = enemy.maxHp;
  enemy.radius = stats.radius;
  enemy.score = stats.score;
  enemy.side = SIDE_SEA;
  enemy.state = STATE_DRIFT;
  enemy.age = 0;
  enemy.stateTime = 0;
  enemy.hitFlash = 0;
  enemy.telegraph = 0;
  enemy.cooldown = stats.spitCooldown ?? 0;
  enemy.sway = stats.sway ?? 0;
  enemy.swayPhase = options.swayPhase ?? random() * Math.PI * 2;
  enemy.spawnY = y;
  enemy.targetY = options.targetY ?? HARBOR.deckY - stats.radius;
  enemy.splitInto = stats.splitInto ?? 0;
  enemy.armorFront = stats.armorFront ?? 0;
  enemy.holdY = stats.holdY ?? 0;
  enemy.spin = 0;
  enemy.wobble = random() * Math.PI * 2;
  enemy.contactDamage = kind === 'boss' ? 2 : 1;
  enemy.baseSpeedScale = options.speedScale ?? 1;
  enemy.speedScale = enemy.baseSpeedScale;
  return enemy;
}

/** Fire one ember bolt from (x, y) toward (aimX, aimY), with `damage` and `pierce` from the boons. */
export function spawnBolt(pool, x, y, aimX, aimY, damage, pierce) {
  const bolt = freeSlot(pool);
  if (bolt === null) return null;
  const dx = aimX - x;
  const dy = aimY - y;
  const len = Math.hypot(dx, dy) || 1;
  bolt.active = true;
  bolt.friendly = true;
  bolt.x = x;
  bolt.y = y;
  bolt.vx = (dx / len) * BOLT.speed;
  bolt.vy = (dy / len) * BOLT.speed;
  bolt.radius = BOLT.radius;
  bolt.damage = damage;
  bolt.pierce = pierce;
  bolt.life = BOLT.life;
  bolt.glow = 1;
  bolt.spin = Math.atan2(dy, dx);
  return bolt;
}

/** Fire one glob of brine from a spitting urchin toward a point. */
export function spawnEnemyShot(pool, x, y, aimX, aimY) {
  const shot = freeSlot(pool);
  if (shot === null) return null;
  const dx = aimX - x;
  const dy = aimY - y;
  const len = Math.hypot(dx, dy) || 1;
  shot.active = true;
  shot.friendly = false;
  shot.x = x;
  shot.y = y;
  shot.vx = (dx / len) * ENEMY_PROJECTILE.speed;
  shot.vy = (dy / len) * ENEMY_PROJECTILE.speed;
  shot.radius = ENEMY_PROJECTILE.radius;
  shot.damage = ENEMY_PROJECTILE.damage;
  shot.pierce = 0;
  shot.life = ENEMY_PROJECTILE.life;
  shot.glow = 0;
  shot.spin = 0;
  return shot;
}

/** Drop a pickup at (x, y) with a small scatter, of `kind` and worth `value`. */
export function spawnDrop(pool, kind, x, y, value, random = Math.random) {
  const drop = freeSlot(pool);
  if (drop === null) return null;
  drop.active = true;
  drop.kind = kind;
  drop.x = x;
  drop.y = y;
  drop.vx = (random() - 0.5) * 90;
  drop.vy = -120 - random() * 90;
  drop.radius = kind === DROP_EMBER ? EMBER_PICKUP.radius : 15;
  drop.life = kind === DROP_EMBER ? EMBER_PICKUP.life : 22;
  drop.value = value;
  drop.bob = random() * Math.PI * 2;
  drop.magnet = false;
  drop.landed = false;
  return drop;
}

/** The barrels a boss fires when it winds up a squall. */
export function spawnBossVolley(pool, x, y, count, spread, aimX, aimY) {
  const base = Math.atan2(aimY - y, aimX - x);
  let made = 0;
  for (let i = 0; i < count; i += 1) {
    const angle = base + (i / Math.max(1, count - 1) - 0.5) * spread;
    const shot = freeSlot(pool);
    if (shot === null) break;
    shot.active = true;
    shot.friendly = false;
    shot.x = x;
    shot.y = y;
    shot.vx = Math.cos(angle) * ENEMY_PROJECTILE.speed * 0.9;
    shot.vy = Math.sin(angle) * ENEMY_PROJECTILE.speed * 0.9;
    shot.radius = ENEMY_PROJECTILE.radius + 2;
    shot.damage = 1;
    shot.pierce = 0;
    shot.life = ENEMY_PROJECTILE.life;
    shot.glow = 1;
    shot.spin = 0;
    made += 1;
  }
  return made;
}

/**
 * Advance one enemy by `dt`. Returns a small bit field the world reads: does it reach the pier,
 * does it want to fire. The species' behavior is one branch each, so the shapes and the threats
 * differ the way the silhouettes do.
 */
export const ENEMY_AT_PIER = 1;
export const ENEMY_WANTS_SHOT = 2;
export function stepEnemy(enemy, dt, player) {
  let events = 0;
  enemy.age += dt;
  enemy.stateTime += dt;
  enemy.wobble += dt * 3;
  if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 3.4);
  const stats = ENEMY_KINDS[enemy.kind] ?? ENEMY_KINDS.drifter;

  if (enemy.state === STATE_STAGGER) {
    // Knocked back by a close hit: drift with the blow and recover into the approach.
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    enemy.vx *= Math.pow(0.88, dt * 60);
    enemy.vy *= Math.pow(0.88, dt * 60);
    if (enemy.stateTime > 0.28 && enemy.hp > 0) {
      enemy.state = STATE_DRIFT;
      enemy.stateTime = 0;
    }
  } else if (enemy.kind === 'dasher') {
    events |= stepDasher(enemy, dt, stats, player);
  } else if (enemy.kind === 'spitter') {
    events |= stepSpitter(enemy, dt, stats, player);
  } else if (enemy.kind === 'boss') {
    events |= stepBoss(enemy, dt, stats, player);
  } else {
    // Drifter, splitter, minnow and brute all ride the swell toward the pier, each at its own pace.
    const swayX = enemy.sway === 0 ? 0 : Math.sin(enemy.wobble + enemy.swayPhase) * enemy.sway;
    const driftX = swayX * dt * 0.6;
    enemy.x += Math.sign(enemy.x - player.x) * 0 + driftX;
    enemy.y += stats.speed * enemy.speedScale * dt;
    if (enemy.kind === 'brute') enemy.x += Math.sin(enemy.age * 0.9) * 14 * dt;
  }

  // Every sea-borne sprite lands on the pier's walking line; the boss is held above it.
  if (enemy.kind !== 'boss' && enemy.y >= enemy.targetY) {
    enemy.y = enemy.targetY;
    events |= ENEMY_AT_PIER;
  }
  return events;
}

/** A gust bat: it holds, telegraphs with a bright wing flare, then dashes at the keeper. */
function stepDasher(enemy, dt, stats, player) {
  let events = 0;
  if (enemy.state === STATE_DRIFT) {
    enemy.y += stats.speed * enemy.speedScale * dt;
    enemy.x += Math.sin(enemy.age * 3 + enemy.swayPhase) * 60 * dt;
    const triggerY = player.y - 190;
    if (enemy.y >= triggerY) {
      enemy.state = STATE_TELEGRAPH;
      enemy.stateTime = 0;
      enemy.telegraph = stats.telegraph;
      enemy.vx = player.x - enemy.x;
    }
  } else if (enemy.state === STATE_TELEGRAPH) {
    enemy.telegraph = Math.max(0, enemy.telegraph - dt);
    if (enemy.telegraph <= 0) {
      enemy.state = STATE_DASH;
      enemy.stateTime = 0;
      const towardX = player.x - enemy.x;
      const towardY = player.y - enemy.y;
      const len = Math.hypot(towardX, towardY) || 1;
      enemy.vx = (towardX / len) * stats.dashSpeed * enemy.speedScale;
      enemy.vy = (towardY / len) * stats.dashSpeed * enemy.speedScale;
    }
  } else if (enemy.state === STATE_DASH) {
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    if (enemy.stateTime > stats.dashTime) {
      enemy.state = STATE_DRIFT;
      enemy.stateTime = 0;
    }
  }
  if (enemy.y >= enemy.targetY) {
    enemy.y = enemy.targetY;
    events |= ENEMY_AT_PIER;
  }
  return events;
}

/** A spitting urchin: it holds offshore and lobs brine globs at the keeper. */
function stepSpitter(enemy, dt, stats, player) {
  let events = 0;
  if (enemy.state !== STATE_TELEGRAPH) {
    enemy.y += stats.speed * enemy.speedScale * dt;
    if (enemy.y >= enemy.holdY) {
      enemy.y = enemy.holdY;
      enemy.state = STATE_HOLD;
      enemy.x += Math.sin(enemy.age * 1.4 + enemy.swayPhase) * 20 * dt;
    }
  }
  enemy.cooldown -= dt;
  if (enemy.cooldown <= 0) {
    events |= ENEMY_WANTS_SHOT;
    enemy.cooldown = stats.spitCooldown;
  }
  return events;
}

/** The boss: swells forward, hangs above the pier, and cycles volley, spawn and rush attacks. */
function stepBoss(enemy, dt, stats, player) {
  let events = 0;
  if (enemy.state === STATE_STAGGER) return events;
  enemy.x += Math.sin(enemy.age * 0.6) * 24 * dt;
  const holdY = 360;
  if (enemy.y < holdY) {
    enemy.y += stats.speed * enemy.speedScale * dt;
  } else {
    enemy.y = holdY + Math.sin(enemy.age * 0.8) * 18;
  }
  enemy.cooldown -= dt;
  if (enemy.cooldown <= 0) {
    events |= ENEMY_WANTS_SHOT;
    enemy.stateTime = 0;
    enemy.cooldown = 2.4;
  }
  return events;
}

/** Damage an enemy; returns true when the blow kills it. `fromX` orients the knockback. */
export function damageEnemy(enemy, amount, fromX, options = {}) {
  const armored = enemy.armorFront > 0 && options.fromFront;
  const applied = armored ? amount * (1 - enemy.armorFront) : amount;
  enemy.hp -= applied;
  enemy.hitFlash = 1;
  if (options.knockback) {
    const dir = Math.sign(enemy.x - fromX) || 1;
    enemy.vx += dir * options.knockback;
    if (enemy.kind !== 'boss') {
      enemy.vy += options.knockback * 0.4;
      enemy.state = STATE_STAGGER;
      enemy.stateTime = 0;
    }
  }
  return enemy.hp <= 0;
}

/** Advance one projectile; returns the bitfield for whether it left the field or hit something. */
export const PROJECTILE_EXPIRED = 1;
export function stepProjectile(shot, dt) {
  shot.life -= dt;
  shot.x += shot.vx * dt;
  shot.y += shot.vy * dt;
  shot.spin += dt * 8;
  if (shot.life <= 0 || shot.x < -40 || shot.x > FIELD.width + 40 || shot.y < -60 || shot.y > FIELD.height + 60) {
    shot.active = false;
    return PROJECTILE_EXPIRED;
  }
  return 0;
}

/** Where a bolt's muzzle glow should sit, and how bright: a small pulse every shot. */
export function muzzlePoint(player) {
  const dx = player.aimX - player.x;
  const dy = player.aimY - (player.y - 44);
  const len = Math.hypot(dx, dy) || 1;
  return { x: player.x + (dx / len) * 30, y: player.y - 44 + (dy / len) * 30 };
}

/** The full extent of a dropped ember's reach from the keeper, for the Magnet Charm boon. */
export function emberMagnetRadius(boonBonus) {
  return EMBER_PICKUP.magnetRadius + boonBonus;
}

/** True while a drop is worth attracting from (x, y) given `radius`. */
export function withinMagnet(drop, x, y, radius) {
  return Math.hypot(drop.x - x, drop.y - y) <= radius;
}

/** Loose ember colour by value, so a big ember reads brighter. */
export function emberColor(value) {
  return value >= 15 ? PALETTE.gold : PALETTE.ember;
}
