// boons.js — the Ember Boons: the draft the keeper chooses from between waves, and their effects.
//
// A boon is data: an id, a name, a tint, a line of flavour, and an `apply` that folds it into the
// run's boon state and returns the short "what it did" line the draft shows. Keeping every effect
// in one table is what lets the draft offer three at random, stack repeats, and cap each one, with
// no branch anywhere else knowing a boon by name.

import { BOON_TINTS } from './config.js';

/** The boon state a run carries: every number a boon can change, with the base values spelled out. */
export function createBoons() {
  return {
    /** Twin Wick: extra bolts per shot. */
    multishot: 0,
    /** Long Wick: how many enemies a bolt passes through. */
    pierce: 0,
    /** Brighter Flame: extra bolt damage. */
    damageBonus: 0,
    /** Oilskin: shields that soak a hit before a life is spent. */
    shields: 0,
    /** Oilskin: extra lives beyond the base three. */
    bonusLives: 0,
    /** Swift Boots: extra walk speed. */
    speedBonus: 0,
    /** Quick Load: how much faster the keeper reloads. */
    cooldownFactor: 1,
    /** Magnet Charm: how much further embers are drawn in. */
    magnetRadius: 0,
    /** Magnet Charm: whether embers fly to the keeper. */
    magnetHome: false,
    /** Slow Tide: the multiplier on enemy speed (below 1 is slower). */
    slowFactor: 1,
    /** Ember Nova: seconds between novas, 0 when the nova is not taken. */
    novaPeriod: 0,
    /** Harbor Ward: how long the keeper is invulnerable after a hit. */
    wardBonus: 0,
    /** Every boon taken, in order, for the side panel. */
    taken: [],
  };
}

/** One entry per boon, in draft order; `max` caps how many times it can be offered and stacked. */
export const BOONS = [
  {
    id: 'twinWick',
    name: 'Twin Wick',
    tint: BOON_TINTS.twinWick,
    flavor: 'A second flame wakes in the lantern.',
    max: 2,
    apply(state) {
      state.multishot += 1;
      return `${state.multishot + 1} bolts per shot`;
    },
  },
  {
    id: 'longWick',
    name: 'Long Wick',
    tint: BOON_TINTS.longWick,
    flavor: 'The bolt keeps its heat through a body.',
    max: 3,
    apply(state) {
      state.pierce += 1;
      return `pierce ${state.pierce}`;
    },
  },
  {
    id: 'brighterFlame',
    name: 'Brighter Flame',
    tint: BOON_TINTS.brighterFlame,
    flavor: 'Hotter embers, shorter storms.',
    max: 5,
    apply(state) {
      state.damageBonus += 8;
      return `+${state.damageBonus} bolt damage`;
    },
  },
  {
    id: 'oilskin',
    name: 'Oilskin',
    tint: BOON_TINTS.oilskin,
      flavor: 'Waxed cloth to keep the spray out.',
    max: 4,
    apply(state) {
      state.shields += 1;
      return `${state.shields} shield${state.shields === 1 ? '' : 's'}`;
    },
  },
  {
    id: 'swiftBoots',
    name: 'Swift Boots',
    tint: BOON_TINTS.swiftBoots,
    flavor: 'Dry planks and a longer stride.',
    max: 3,
    apply(state) {
      state.speedBonus += 90;
      return `+${state.speedBonus} walk speed`;
    },
  },
  {
    id: 'magnetCharm',
    name: 'Magnet Charm',
    tint: BOON_TINTS.magnetCharm,
    flavor: 'Loose embers lean toward the lantern.',
    max: 2,
    apply(state) {
      state.magnetRadius += 96;
      state.magnetHome = true;
      return `embers drawn from ${state.magnetRadius}px`;
    },
  },
  {
    id: 'slowTide',
    name: 'Slow Tide',
    tint: BOON_TINTS.slowTide,
    flavor: 'The swell itself grows heavy.',
    max: 3,
    apply(state) {
      state.slowFactor *= 0.88;
      const percent = Math.round((1 - state.slowFactor) * 100);
      return `enemies ${percent}% slower`;
    },
  },
  {
    id: 'emberNova',
    name: 'Ember Nova',
    tint: BOON_TINTS.emberNova,
    flavor: 'Now and then the whole lantern flares.',
    max: 2,
    apply(state) {
      state.novaPeriod = state.novaPeriod === 0 ? 8 : state.novaPeriod * 0.72;
      return `nova every ${state.novaPeriod.toFixed(1)}s`;
    },
  },
  {
    id: 'quickLoad',
    name: 'Quick Load',
    tint: BOON_TINTS.quickLoad,
    flavor: 'The keeper feeds the wick by feel.',
    max: 3,
    apply(state) {
      state.cooldownFactor *= 0.8;
      const percent = Math.round((1 - state.cooldownFactor) * 100);
      return `${percent}% faster reload`;
    },
  },
  {
    id: 'harborWard',
    name: 'Harbor Ward',
    tint: BOON_TINTS.harborWard,
    flavor: 'Salt and old rope keep the dark out.',
    max: 2,
    apply(state) {
      state.wardBonus += 0.7;
      return `+${state.wardBonus.toFixed(1)}s veil after a hit`;
    },
  },
];

const BY_ID = new Map(BOONS.map((boon) => [boon.id, boon]));

/** The boon with `id`, or undefined. */
export function boonById(id) {
  return BY_ID.get(id);
}

/** How many times a boon has already been taken in this run. */
export function countTaken(boonState, id) {
  let n = 0;
  for (const entry of boonState.taken) if (entry.id === id) n += 1;
  return n;
}

/**
 * Draft three boons for the keeper to pick from, weighted away from ones already capped and never
 * repeating within the offer. `random` is the run's seeded generator so a staged wave drafts the
 * same three cards; a run's later drafts feel different because the stream has moved on.
 */
export function draftBoons(boonState, random, options = {}) {
  const count = options.count ?? 3;
  let pool = BOONS.filter((boon) => countTaken(boonState, boon.id) < boon.max);
  // A run long enough to cap everything gets an offer anyway rather than an empty draft.
  if (pool.length < count) pool = BOONS.slice();
  const shuffled = random.shuffle(pool);
  return shuffled.slice(0, count).map((boon) => ({ ...boon }));
}

/** Fold a drafter-offered boon into the run and record it; returns the effect line. */
export function takeBoon(run, boon) {
  const effect = boon.apply(run.boons);
  run.boons.taken.push({ id: boon.id, name: boon.name, tint: boon.tint, effect });
  return effect;
}
