// audio.js — every sound the game makes, synthesized with the Web Audio API. No files, no network.
//
// The context is created on the first user gesture (browsers block audio before one) and every
// effect is a short shaped oscillator or a burst of noise, so the whole soundtrack is a few
// hundred bytes of code. The mute choice is respected here and reported back to the HUD.

import { MUTE_KEY } from './config.js';

/** A bank of named effects, each a small closure over (context, destination, time). */
const EFFECTS = {
  /** The ember bolt: a quick downward blip, the keeper's main sound. */
  bolt: (ctx, out, t) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(330, t + 0.11);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.13);
  },
  /** A bolt landing on a storm sprite: a short noise tick under a low thud. */
  hit: (ctx, out, t, noise) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.1);
    noise(ctx, out, t, 0.05, 0.09, 2400);
  },
  /** A storm sprite bursting: a filtered noise splash falling in pitch. */
  pop: (ctx, out, t, noise) => {
    noise(ctx, out, t, 0.22, 0.18, 1600);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.22);
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.25);
  },
  /** The keeper's lantern taking a hit: a sour descending tone and a low thump. */
  hurt: (ctx, out, t) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.5);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.56);
  },
  /** Picking an ember up: a bright rising couple of notes. */
  ember: (ctx, out, t) => {
    for (let i = 0; i < 2; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660 + i * 220, t + i * 0.05);
      gain.gain.setValueAtTime(0.09, t + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.16);
      osc.connect(gain).connect(out);
      osc.start(t + i * 0.05);
      osc.stop(t + i * 0.05 + 0.18);
    }
  },
  /** A heart or oil drum powerup: a warm three-note rise. */
  powerup: (ctx, out, t) => {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.07);
      gain.gain.setValueAtTime(0.11, t + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.2);
      osc.connect(gain).connect(out);
      osc.start(t + i * 0.07);
      osc.stop(t + i * 0.07 + 0.22);
    });
  },
  /** The combo ticking up a step: a small sparkle, higher with the multiplier. */
  combo: (ctx, out, t, noise, step) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const freq = 620 * Math.pow(1.09, Math.min(step, 24));
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.07, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.11);
  },
  /** Choosing an Ember Boon: a generous chord. */
  boon: (ctx, out, t) => {
    [392, 523, 659, 784].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  },
  /** A wave clearing: a short fanfare. */
  wave: (ctx, out, t) => {
    [523, 659, 784, 1046, 1318].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);
      gain.gain.setValueAtTime(0.08, t + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.3);
      osc.connect(gain).connect(out);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.32);
    });
  },
  /** The boss arriving: a long low swell. */
  boss: (ctx, out, t) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, t);
    osc.frequency.linearRampToValueAtTime(110, t + 1.2);
    osc.frequency.linearRampToValueAtTime(70, t + 2.0);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 2.2);
  },
  /** Ember Nova firing: a bright sweep. */
  nova: (ctx, out, t) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(1400, t + 0.35);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + 0.42);
  },
  /** Game over: a slow falling minor figure. */
  over: (ctx, out, t) => {
    [523, 466, 392, 311].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.2);
      gain.gain.setValueAtTime(0.13, t + i * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.2 + 0.45);
      osc.connect(gain).connect(out);
      osc.start(t + i * 0.2);
      osc.stop(t + i * 0.2 + 0.5);
    });
  },
  /** Pressing start: a rising confirm. */
  start: (ctx, out, t) => {
    [392, 523, 784].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      gain.gain.setValueAtTime(0.12, t + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.25);
      osc.connect(gain).connect(out);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.27);
    });
  },
};

/** A short burst of white noise through a band filter: the body of most impacts. */
function noiseBurst(ctx, out, t, seconds, volume, cutoff) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  source.connect(filter).connect(gain).connect(out);
  source.start(t);
  source.stop(t + seconds);
}

/**
 * Build the sound system. `create()` opens the audio context on the first gesture; `play(name)`
 * schedules an effect; `toggleMute()` flips the mute choice and reports it. Every method is safe to
 * call before the context exists: the call is simply dropped.
 */
export function createAudio() {
  let context = null;
  let master = null;
  let muted = readMuted();
  /** How many effects are playing at once, to keep a busy wave from clipping. */
  let voices = 0;

  function readMuted() {
    try {
      return window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function saveMuted(value) {
    try {
      window.localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch {
      // Storage can be off (private windows): the choice then lasts this visit only.
    }
  }

  /** Open the context; called on the first gesture and safe to call again. */
  function unlock() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return;
    context = new Ctor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(context.destination);
  }

  /** Play a named effect now, at the context's current time. */
  function play(name) {
    if (muted || context === null || master === null) return;
    const effect = EFFECTS[name];
    if (effect === undefined) return;
    if (voices > 22) return;
    voices += 1;
    const t = context.currentTime;
    try {
      effect(context, master, t, (ctx, out, at, seconds, volume, cutoff) => noiseBurst(ctx, out, at, seconds, volume, cutoff), 0);
    } catch {
      // A closed context mid-effect is not worth failing a frame over.
    }
    window.setTimeout(() => {
      voices = Math.max(0, voices - 1);
    }, 400);
  }

  /** Play the combo sparkle one step higher; `step` is the chain count. */
  function combo(step) {
    if (muted || context === null || master === null) return;
    try {
      EFFECTS.combo(context, master, context.currentTime, noiseBurst, step);
    } catch {
      // Ignore a closed context.
    }
  }

  function toggleMute() {
    muted = !muted;
    saveMuted(muted);
    if (master !== null) master.gain.value = muted ? 0 : 0.85;
    return muted;
  }

  return {
    unlock,
    play,
    combo,
    toggleMute,
    isMuted: () => muted,
    hasContext: () => context !== null,
  };
}
