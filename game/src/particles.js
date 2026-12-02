// particles.js — the juice layer: sparks, smoke, rings, splashes and floating score text.
//
// Everything here is a fixed-size pool allocated once, so no frame allocates and the renderer can
// read the live arrays directly. Particles are purely visual: they never touch the simulation, so
// the same seed gives the same frame even though particles use their own cheap entropy.

import { FONT, PALETTE } from './config.js';

const PARTICLE_CAP = 900;
const FLOATER_CAP = 48;
/** Particle shapes: a soft dot, a streak along velocity, a hollow expanding ring, a square shard. */
export const SHAPE_DOT = 'dot';
export const SHAPE_STREAK = 'streak';
export const SHAPE_RING = 'ring';
export const SHAPE_SHARD = 'shard';
export const SHAPE_SMOKE = 'smoke';

/**
 * Build the visual-effects system: two pools and the spawn helpers the simulation calls into.
 * `random` is the run's seeded generator (a `() => [0,1)` function), so a staged scene's sparks
 * land in the same place every time while normal play changes with the seed.
 */
export function createParticles(random = Math.random) {
  const particles = [];
  for (let i = 0; i < PARTICLE_CAP; i += 1) {
    particles.push({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3,
      color: '#fff', shape: SHAPE_DOT, gravity: 0, drag: 0.9, spin: 0, angle: 0, glow: false,
    });
  }
  const floaters = [];
  for (let i = 0; i < FLOATER_CAP; i += 1) {
    floaters.push({ active: false, x: 0, y: 0, vy: 0, life: 0, maxLife: 1, text: '', color: PALETTE.text, size: 22, weight: 'bold' });
  }
  let cursor = 0;
  let floaterCursor = 0;

  /** Take the next free particle, reusing the oldest slot when the pool is full. */
  function take() {
    for (let i = 0; i < PARTICLE_CAP; i += 1) {
      const p = particles[cursor];
      cursor = (cursor + 1) % PARTICLE_CAP;
      if (!p.active) return p;
    }
    const p = particles[cursor];
    cursor = (cursor + 1) % PARTICLE_CAP;
    return p;
  }

  /**
   * Spawn one particle. Every field is optional: the defaults make a small bright dot that fades
   * where it is. `seconds` is its lifetime; `size` its radius in playfield pixels.
   */
  function spawn(options) {
    const p = take();
    p.active = true;
    p.x = options.x;
    p.y = options.y;
    p.vx = options.vx ?? 0;
    p.vy = options.vy ?? 0;
    p.maxLife = options.seconds ?? 0.5;
    p.life = p.maxLife;
    p.size = options.size ?? 4;
    p.color = options.color ?? PALETTE.bolt;
    p.shape = options.shape ?? SHAPE_DOT;
    p.gravity = options.gravity ?? 0;
    p.drag = options.drag ?? 0.86;
    p.spin = options.spin ?? 0;
    p.angle = options.angle ?? 0;
    p.glow = options.glow ?? false;
    return p;
  }

  /** A round burst of sparks: the default on every hit and pickup. */
  function burst(x, y, options = {}) {
    const count = options.count ?? 12;
    const speed = options.speed ?? 220;
    const spread = options.spread ?? Math.PI * 2;
    const base = options.angle ?? 0;
    for (let i = 0; i < count; i += 1) {
      const angle = base + (spread === Math.PI * 2 ? (i / count) * spread : (i / Math.max(1, count - 1) - 0.5) * spread);
      const jitter = 0.6 + random() * 0.8;
      spawn({
        x, y,
        vx: Math.cos(angle) * speed * jitter,
        vy: Math.sin(angle) * speed * jitter,
        seconds: (options.seconds ?? 0.5) * (0.7 + random() * 0.6),
        size: (options.size ?? 4) * (0.6 + random() * 0.8),
        color: options.color ?? PALETTE.bolt,
        shape: options.shape ?? (options.streak ? SHAPE_STREAK : SHAPE_DOT),
        gravity: options.gravity ?? 120,
        drag: options.drag ?? 0.9,
        glow: options.glow ?? true,
      });
    }
  }

  /** An expanding hollow ring: the reading for a shockwave, a nova, or a heavy death. */
  function ring(x, y, options = {}) {
    spawn({
      x, y,
      seconds: options.seconds ?? 0.45,
      size: options.size ?? 20,
      color: options.color ?? PALETTE.bolt,
      shape: SHAPE_RING,
      vx: options.vx ?? 0,
      vy: options.vy ?? 0,
      glow: true,
    });
  }

  /** A short-lived glow sprite: a muzzle flash, a lantern flare, a hit spark. */
  function flare(x, y, options = {}) {
    spawn({
      x, y,
      seconds: options.seconds ?? 0.16,
      size: options.size ?? 18,
      color: options.color ?? PALETTE.boltCore,
      shape: SHAPE_DOT,
      glow: true,
      drag: 1,
    });
  }

  /** A curl of smoke that rises and widens: the pier's own weather. */
  function smoke(x, y, options = {}) {
    spawn({
      x, y,
      vx: (random() - 0.5) * 30,
      vy: options.vy ?? -26,
      seconds: options.seconds ?? 1.4,
      size: options.size ?? 22,
      color: options.color ?? 'rgba(150,170,210,0.22)',
      shape: SHAPE_SMOKE,
      drag: 0.97,
    });
  }

  /** A splash of foam at the sea line: droplets that arc up and fall back. */
  function splash(x, y, options = {}) {
    const count = options.count ?? 10;
    for (let i = 0; i < count; i += 1) {
      spawn({
        x: x + (random() - 0.5) * 30,
        y,
        vx: (random() - 0.5) * 160,
        vy: -140 - random() * 190,
        seconds: 0.7 + random() * 0.5,
        size: 2 + random() * 3,
        color: options.color ?? PALETTE.seaFoam,
        shape: SHAPE_DOT,
        gravity: 620,
        drag: 0.99,
      });
    }
  }

  /** Shards that spin and fall: the debris of a shattering storm sprite. */
  function shards(x, y, options = {}) {
    const count = options.count ?? 8;
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const speed = (options.speed ?? 190) * (0.5 + random());
      spawn({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        seconds: 0.6 + random() * 0.6,
        size: (options.size ?? 6) * (0.7 + random() * 0.8),
        color: options.color ?? PALETTE.gold,
        shape: SHAPE_SHARD,
        gravity: 520,
        drag: 0.94,
        spin: (random() - 0.5) * 12,
      });
    }
  }

  /** One floating line of text: a score value, a pickup name, a warning over the pier. */
  function floatText(x, y, text, options = {}) {
    const f = floaters[floaterCursor];
    floaterCursor = (floaterCursor + 1) % FLOATER_CAP;
    f.active = true;
    f.x = x;
    f.y = y;
    f.vy = options.vy ?? -46;
    f.maxLife = options.seconds ?? 0.95;
    f.life = f.maxLife;
    f.text = text;
    f.color = options.color ?? PALETTE.gold;
    f.size = options.size ?? 22;
    f.weight = options.weight ?? 'bold';
    return f;
  }

  /** Advance every live particle and floater by `dt` seconds, retiring the dead. */
  function update(dt) {
    for (let i = 0; i < PARTICLE_CAP; i += 1) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      if (p.shape === SHAPE_SMOKE) p.size += 26 * dt;
    }
    for (let i = 0; i < FLOATER_CAP; i += 1) {
      const f = floaters[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.94, dt * 60);
    }
  }

  /** Forget every particle and floater, for a fresh run. */
  function clear() {
    for (const p of particles) p.active = false;
    for (const f of floaters) f.active = false;
  }

  return { particles, floaters, spawn, burst, ring, flare, smoke, splash, shards, floatText, update, clear };
}

/** How long a floating line lives, in seconds, for callers that want to stagger text. */
export const FLOATER_LIFE = 0.95;
/** The font string a floater of a given size and weight draws in. */
export function floaterFont(size, weight = 'bold') {
  return `${weight} ${size}px ${FONT}`;
}
