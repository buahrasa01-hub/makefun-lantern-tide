// rng.js — a small seeded random number generator and the helpers built on it.
//
// One mulberry32 stream drives every random choice in the game, so a seed repeats a whole session
// exactly: the screenshot scenes rely on that to stage the same frame every time.

/**
 * Make a seeded generator: mulberry32, a fast 32-bit stream. The same seed gives the same numbers.
 * `seed` is coerced to a 32-bit integer, so a string or a float is fine but is best passed as int.
 */
export function createRng(seed) {
  let state = (Number(seed) | 0) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return next;
}

/** A generator with the helpers a game needs; every method draws from the one stream in order. */
export function createRandom(seed) {
  const next = createRng(seed);
  /** A float in [min, max). */
  const range = (min, max) => min + next() * (max - min);
  /** An integer in [min, max], both ends included. */
  const int = (min, max) => Math.floor(min + next() * (max - min + 1));
  /** True with probability `chance` (1 always, 0 never). */
  const chance = (probability) => next() < probability;
  /** One element of `list`, or undefined for an empty list. */
  const pick = (list) => (list.length === 0 ? undefined : list[Math.floor(next() * list.length)]);
  /** A unit vector at a random angle. */
  const direction = (angle = next() * Math.PI * 2) => ({ x: Math.cos(angle), y: Math.sin(angle) });
  /** A new array with the elements of `list` in a random order (Fisher-Yates). */
  const shuffle = (list) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const swap = out[i];
      out[i] = out[j];
      out[j] = swap;
    }
    return out;
  };
  return { next, range, int, chance, pick, direction, shuffle };
}

/** The largest seed the RNG starts cleanly from; also the range a random seed is drawn from. */
export const SEED_MAX = 4294967296;
