// waves.js — the campaign: what each of the twelve waves sends, and the endless tail after it.
//
// A wave is planned, not scripted per frame: `planWave` returns a list of spawn events, each with
// a time in seconds and the species and lane to send. The world's wave director drains that list as
// the wave's clock runs, so the escalation is one readable table plus a boss plan, and adding a
// wave is adding a row rather than an `if`.

import { ENEMY_KINDS, FIELD, HARBOR, RULES } from './config.js';

/** The wave number that is a boss: every fourth wave in the campaign, and every fourth after it. */
export function isBossWave(wave) {
  return wave % RULES.bossEvery === 0;
}

/** True while the campaign still has a written wave; past it the run is endless. */
export function inCampaign(wave) {
  return wave <= RULES.campaignWaves;
}

/** The lanes enemies drift down, spread across the sea so the pier is threatened end to end. */
const LANES = 9;
function laneX(index, random) {
  const spacing = (FIELD.width - 200) / (LANES - 1);
  return 100 + index * spacing + random.range(-26, 26);
}

/**
 * How hard a wave is: a speed multiplier on every storm sprite and how many extra hit points the
 * tier adds. The campaign climbs to about 1.45x speed and tier 4; the endless tail keeps climbing
 * slowly so a long run never runs out of threat.
 */
export function waveIntensity(wave) {
  const campaign = Math.min(wave, RULES.campaignWaves);
  const beyond = Math.max(0, wave - RULES.campaignWaves);
  const speed = 1 + (campaign - 1) * 0.038 + beyond * 0.05;
  const tier = 1 + Math.floor((campaign - 1) / 3) + Math.floor(beyond / 2);
  return { speed: Math.min(speed, 2.6), tier: Math.min(tier, 9) };
}

/** The species a wave may send at all, so an early wave never meets a late one's monsters. */
function rosterFor(wave) {
  const roster = ['drifter'];
  if (wave >= 2) roster.push('dasher');
  if (wave >= 3) roster.push('splitter');
  if (wave >= 5) roster.push('brute');
  if (wave >= 6) roster.push('spitter');
  return roster;
}

/** How many storm sprites a wave sends, before bosses: a readable curve, capped for the pool. */
function wavePopulation(wave) {
  if (isBossWave(wave)) return 12 + Math.min(wave, RULES.campaignWaves) * 2;
  return 8 + wave * 2 + Math.floor(wave * wave * 0.06);
}

/**
 * Plan a wave: the spawn events, when the lane is quiet, the species mix and (for a boss) the boss
 * plan. The events are sorted by time, so the director just walks them.
 */
export function planWave(wave, random) {
  const intensity = waveIntensity(wave);
  const roster = rosterFor(wave);
  const population = Math.min(wavePopulation(wave), 46);
  const events = [];
  const spawnSpan = Math.max(6, 16 - wave * 0.5);
  let it = 0;
  const laneBag = [];

  /** Draw a lane without repeating one until the bag empties: enemies stay spread, never stacked. */
  function drawLane() {
    if (laneBag.length === 0) {
      for (let i = 0; i < LANES; i += 1) laneBag.push(i);
      random.shuffle(laneBag);
    }
    return laneBag.pop();
  }

  // The mix leans on the newest species the wave unlocked, with drifters filling the rest.
  const weights = roster.map((kind, index) => ({ kind, weight: 1 + index }));
  const totalWeight = weights.reduce((sum, entry) => sum + entry.weight, 0);
  function pickKind() {
    let roll = random.range(0, totalWeight);
    for (const entry of weights) {
      roll -= entry.weight;
      if (roll <= 0) return entry.kind;
    }
    return 'drifter';
  }

  for (let index = 0; index < population; index += 1) {
    const kind = index < 3 && wave > 2 ? 'drifter' : pickKind();
    // A file of a single species, or a loose scatter, both read as a wave; alternate in threes.
    const group = Math.floor(it / 3);
    const alongFile = group % 2 === 0;
    const lane = alongFile ? drawLane() : random.int(0, LANES - 1);
    const time = (index / population) * spawnSpan + random.range(0, 0.5) + (alongFile ? (it % 3) * 0.12 : 0);
    events.push({ time, kind, x: laneX(lane, random), speed: intensity.speed, tier: intensity.tier });
    it += 1;
  }

  events.sort((a, b) => a.time - b.time);
  const last = events.length > 0 ? events[events.length - 1].time : 0;
  return {
    wave,
    boss: isBossWave(wave),
    intensity,
    events,
    /** The wave is over once the clock passes the last spawn and the sea has emptied. */
    spawnSpan: last + 0.5,
    bossPlan: isBossWave(wave) ? planBoss(wave, intensity) : null,
  };
}

/**
 * A boss plan: the Mother of Squalls' hit points, where she enters, and the attack pattern list she
 * cycles, each with its own telegraph. The pattern names are shown over her health bar.
 */
export function planBoss(wave, intensity) {
  const cycles = Math.floor((wave - RULES.bossEvery) / RULES.bossEvery);
  const base = ENEMY_KINDS.boss.hp + cycles * 900;
  return {
    name: ENEMY_KINDS.boss.name,
    hp: Math.round(base * (1 + (intensity.speed - 1) * 0.4)),
    enterFrom: 'sea',
    startY: 40,
    holdY: HARBOR.horizonY + 64,
    patterns: [
      { id: 'squallVolley', name: 'Squall Volley', telegraph: 0.9, recover: 1.5, shots: 9, spread: 1.5 },
      { id: 'spawnSpray', name: 'Spawn Spray', telegraph: 1.0, recover: 1.7, spawns: 3, kind: 'minnow' },
      { id: 'tideRush', name: 'Tide Rush', telegraph: 1.1, recover: 1.8, kind: 'dasher', spawns: 2 },
      { id: 'gloomRing', name: 'Gloom Ring', telegraph: 1.2, recover: 1.9, shots: 16, spread: Math.PI * 2 },
    ],
    /** A wave-8+ boss mixes in the ring; an earlier one keeps to the simpler three. */
    patternCount: wave >= 8 ? 4 : 3,
  };
}

/**
 * The director's state for one wave: which event is next and how long the wave has run. `step`
 * returns the events due this frame and reports when the plan is spent and the sea is clear.
 */
export function createWaveDirector(plan, random) {
  let cursor = 0;
  let clock = 0;
  let bossSpawned = false;
  let bossDone = false;
  return {
    plan,
    get clock() {
      return clock;
    },
    get bossActive() {
      return bossSpawned && !bossDone;
    },
    markBossDead() {
      bossDone = true;
    },
    /** Advance by `dt`; return the spawn events due, each `{ kind, x, speed, tier }`. */
    step(dt) {
      clock += dt;
      const due = [];
      while (cursor < plan.events.length && plan.events[cursor].time <= clock) {
        due.push(plan.events[cursor]);
        cursor += 1;
      }
      const allSpawned = cursor >= plan.events.length;
      if (plan.boss && !bossSpawned && allSpawned) {
        bossSpawned = true;
        due.push({ boss: true });
      }
      return due;
    },
    /** Whether every planned spawn has happened. */
    get spawnsDone() {
      return cursor >= plan.events.length && (!plan.boss || bossSpawned);
    },
    /** Whether the whole plan is spent and its boss (if any) is dead. */
    get finished() {
      return cursor >= plan.events.length && (!plan.boss || bossDone);
    },
  };
}

/** A short line the HUD shows as a wave begins: what kind of trouble is coming. */
export function waveTagline(wave) {
  if (isBossWave(wave)) return 'The Mother of Squalls rises';
  const tags = [
    'the tide turns',
    'gusts off the breakwater',
    'brine spawnlings',
    'the swell quickens',
    'barnacle brutes',
    'urchins spit',
    'a hard tide',
    'the storm thickens',
  ];
  return tags[Math.min(wave - 1, tags.length - 1)];
}
