// config.js — every tuning number, colour, enemy stat and shared name, in one place.
//
// The playfield is a fixed 1280x720 logical area ("the harbor") that the renderer scales to fit
// the window, so no rule below depends on the screen size. The harbor is a night pier: open sea
// from the horizon down to the deck, the pier itself along the bottom, the sky above the horizon.

/** The fixed logical play area, in pixels; the renderer scales it and letterboxes the margin. */
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
export const MAX_FRAME = 0.25;

/** The harbor's geometry: where the sky ends, the sea runs, and the pier deck lies. */
export const HARBOR = {
  horizonY: 296,
  seaTopY: 300,
  /** The top surface of the pier deck: where the keeper stands and enemies land. */
  deckY: 598,
  deckHeight: 260,
  /** The waterline seen under the deck, for reflections. */
  waterBottomY: 720,
  lanternPostCount: 7,
  boatCount: 4,
  starCount: 150,
};

export const LIVES = 3;

/** Ember boons, Tide Combo, wave and score pacing: the arcade's spine. */
export const RULES = {
  campaignWaves: 12,
  bossEvery: 4,
  waveClearBonus: 250,
  lifeBonusPerWave: 400,
  maxLives: 6,
  emberValue: 5,
  startFireCooldown: 0.185,
  minFireCooldown: 0.075,
  startBoltDamage: 10,
  startBoltPierce: 0,
  startSpeed: 430,
  maxComboMultiplier: 8,
  comboChainPerStep: 5,
  comboDecaySeconds: 2.4,
  comboDecayRate: 2.2,
  riskyRadius: 132,
  riskyMultiplier: 1.6,
  invulnerableSeconds: 1.6,
  novaPeriod: 8,
  novaRadius: 190,
  novaDamage: 34,
};

export const PLAYER = {
  width: 46,
  height: 62,
  /** The keeper's feet rest on the deck; x is the walk range along the pier. */
  xMin: 64,
  xMax: 1216,
  feetY: HARBOR.deckY,
  knockback: 26,
};

export const BOLT = {
  speed: 780,
  radius: 7,
  life: 1.4,
  knockback: 90,
};

export const ENEMY_PROJECTILE = {
  speed: 300,
  radius: 11,
  life: 6,
  damage: 1,
};

export const EMBER_PICKUP = {
  radius: 9,
  magnetRadius: 74,
  magnetPull: 620,
  life: 14,
  driftSpeed: 40,
};

/** Every enemy species: hit points, speed, score, silhouette size and how it touches the pier. */
export const ENEMY_KINDS = {
  drifter: {
    name: 'Gloom Jelly',
    hp: 20,
    speed: 44,
    score: 60,
    radius: 30,
    contact: 'pier',
    sway: 46,
    dropChance: 0.55,
  },
  dasher: {
    name: 'Gust Bat',
    hp: 16,
    speed: 96,
    score: 80,
    radius: 26,
    contact: 'pier',
    dashSpeed: 470,
    telegraph: 0.55,
    dashTime: 0.42,
    dropChance: 0.6,
  },
  splitter: {
    name: 'Brine Spawnling',
    hp: 30,
    speed: 62,
    score: 90,
    radius: 32,
    contact: 'pier',
    splitInto: 2,
    splitKind: 'minnow',
    dropChance: 0.5,
  },
  minnow: {
    name: 'Brine Minnow',
    hp: 10,
    speed: 120,
    score: 25,
    radius: 17,
    contact: 'pier',
    dropChance: 0.3,
  },
  brute: {
    name: 'Barnacle Brute',
    hp: 105,
    speed: 34,
    score: 220,
    radius: 44,
    contact: 'pier',
    armorFront: 0.2,
    dropChance: 1,
  },
  spitter: {
    name: 'Spitting Urchin',
    hp: 38,
    speed: 58,
    score: 140,
    radius: 30,
    contact: 'pier',
    holdY: 360,
    spitCooldown: 2.2,
    telegraph: 0.5,
    dropChance: 0.7,
  },
  boss: {
    name: 'Mother of Squalls',
    hp: 1500,
    speed: 26,
    score: 4000,
    radius: 116,
    contact: 'boss',
    dropChance: 1,
  },
};

/** Colours: a cold storm sea against warm lantern light, tuned for contrast at a glance. */
export const PALETTE = {
  backdrop: '#05070f',
  skyTop: '#0a1030',
  skyMid: '#152a4d',
  skyLow: '#2b4a66',
  horizonGlow: '#6d5f78',
  moon: '#f7ebc8',
  moonGlow: 'rgba(247,235,200,0.18)',
  star: '#dfe9ff',
  seaDeep: '#0a1830',
  seaMid: '#0f2a45',
  seaTop: '#173d5c',
  seaFoam: '#cfe4f2',
  pierDeck: '#4a3624',
  pierPlank: '#5d452c',
  pierEdge: '#7a5c38',
  pierShadow: '#241a10',
  post: '#31241a',
  lanternWarm: '#ffcf6b',
  lanternCore: '#fff3cf',
  lanternGlow: 'rgba(255,196,92,0.28)',
  player: '#ffb347',
  playerDark: '#8a5a22',
  cloak: '#2c3f63',
  bolt: '#ffd479',
  boltCore: '#fff6dc',
  ember: '#ff9a3c',
  combo: '#ffd166',
  ok: '#7fe3a1',
  warn: '#ff7a5c',
  bad: '#e5534b',
  panel: 'rgba(10,14,26,0.86)',
  panelEdge: '#3b4a72',
  text: '#f2f5ff',
  muted: '#9fb0d0',
  gold: '#ffd479',
  jelly: '#a98bff',
  jellyGlow: '#e2d4ff',
  bat: '#8d6bd6',
  batWing: '#5b3fa0',
  spawnling: '#57d0c0',
  minnow: '#8ef0e2',
  brute: '#c08a3e',
  brutePlate: '#8a6228',
  urchin: '#5db26a',
  urchinSpike: '#d8f5c8',
  boss: '#c46bd6',
  bossCore: '#ffd9ff',
  bossTentacle: '#7a3fa0',
  glob: '#a7e36a',
  white: '#ffffff',
  black: '#04060c',
};

/** Boon tint colours, keyed by boon id, so a card and its panel chip always match. */
export const BOON_TINTS = {
  twinWick: '#ffd479',
  longWick: '#9fd6ff',
  brighterFlame: '#ff8a4c',
  oilskin: '#7fe3a1',
  swiftBoots: '#7ee0ff',
  magnetCharm: '#c9a3ff',
  slowTide: '#83b6ff',
  emberNova: '#ff6fae',
  quickLoad: '#ffc857',
  harborWard: '#ffb0d0',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, -apple-system, sans-serif';
export const MONO = '"DejaVu Sans Mono", "Courier New", monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-tide.best';
/** Where the mute choice is kept between visits. */
export const MUTE_KEY = 'lantern-tide.muted';
