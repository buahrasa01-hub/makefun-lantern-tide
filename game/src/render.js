// render.js — background and sprites: everything the eye sees except the HUD (hud.js) and the
// screens (shots/panels, also hud.js). Given the run state it paints the harbor, then the cast.
//
// Two things keep the frame cheap and steady: the night sky, its stars, the distant boats and the
// strings of lanterns are generated once into an offscreen canvas ("the harbor backdrop") and
// blitted, and the animated sea is a handful of layered sine ribbons rather than an image. Every
// sprite is a small procedural drawing, so the whole game is code, no asset files.

import {
  BOON_TINTS, BOLT, EMBER_PICKUP, ENEMY_KINDS, FIELD, FONT, HARBOR, PALETTE, PLAYER,
} from './config.js';
import { DROP_EMBER, DROP_HEART, DROP_OIL } from './entities.js';
import { SHAPE_DOT, SHAPE_RING, SHAPE_SHARD, SHAPE_SMOKE, SHAPE_STREAK, floaterFont } from './particles.js';

/** A cached `size px font` string, so a frame allocates no font strings. */
function fontOf(size, family = FONT) {
  return `${size}px ${family}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let backdrop = null;
  let backdropCtx = null;
  const fonts = new Map();
  const stars = [];
  const boats = [];
  const lanternPosts = [];
  const stringLights = [];
  const time = { t: 0 };

  /** Build the static night: gradient sky, moon, stars, distant boat lights, the pier. */
  function buildBackdrop() {
    backdrop = document.createElement('canvas');
    backdrop.width = FIELD.width;
    backdrop.height = HARBOR.deckY + 24;
    backdropCtx = backdrop.getContext('2d');
    paintSky();
    paintStars();
    paintMoon();
    paintBoatLights();
    paintPier();
  }

  function paintSky() {
    const g = backdropCtx.createLinearGradient(0, 0, 0, HARBOR.seaTopY);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.45, PALETTE.skyMid);
    g.addColorStop(0.82, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.horizonGlow);
    backdropCtx.fillStyle = g;
    backdropCtx.fillRect(0, 0, FIELD.width, HARBOR.seaTopY);
  }

  function paintStars() {
    let seed = 1337;
    const next = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < HARBOR.starCount; i += 1) {
      const x = next() * FIELD.width;
      const y = next() * (HARBOR.horizonY - 30);
      const size = 0.6 + next() * 1.8;
      const alpha = 0.25 + next() * 0.7;
      stars.push({ x, y, size, phase: next() * Math.PI * 2, speed: 0.6 + next() * 1.6, base: alpha });
      backdropCtx.fillStyle = `rgba(223,233,255,${alpha.toFixed(2)})`;
      backdropCtx.fillRect(x, y, size, size);
    }
  }

  function paintMoon() {
    const mx = 1010;
    const my = 128;
    const glow = backdropCtx.createRadialGradient(mx, my, 12, mx, my, 150);
    glow.addColorStop(0, PALETTE.moonGlow);
    glow.addColorStop(1, 'rgba(255,240,200,0)');
    backdropCtx.fillStyle = glow;
    backdropCtx.fillRect(mx - 160, my - 160, 320, 320);
    backdropCtx.fillStyle = PALETTE.moon;
    backdropCtx.beginPath();
    backdropCtx.arc(mx, my, 58, 0, Math.PI * 2);
    backdropCtx.fill();
    backdropCtx.fillStyle = 'rgba(200,190,160,0.5)';
    backdropCtx.beginPath();
    backdropCtx.arc(mx - 18, my - 14, 12, 0, Math.PI * 2);
    backdropCtx.arc(mx + 16, my + 10, 8, 0, Math.PI * 2);
    backdropCtx.arc(mx - 4, my + 22, 6, 0, Math.PI * 2);
    backdropCtx.fill();
  }

  function paintBoatLights() {
    let seed = 91;
    const next = () => {
      seed = (seed * 22695477 + 1) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < HARBOR.boatCount; i += 1) {
      const x = 150 + i * 260 + next() * 60;
      const y = HARBOR.seaTopY + 6 + next() * 20;
      const width = 70 + next() * 60;
      boats.push({ x, y, width, bob: next() * Math.PI * 2, mast: 40 + next() * 30 });
      backdropCtx.fillStyle = 'rgba(6,10,20,0.92)';
      backdropCtx.beginPath();
      backdropCtx.moveTo(x - width / 2, y);
      backdropCtx.quadraticCurveTo(x, y + 16, x + width / 2, y);
      backdropCtx.closePath();
      backdropCtx.fill();
      backdropCtx.strokeStyle = 'rgba(6,10,20,0.92)';
      backdropCtx.lineWidth = 2;
      backdropCtx.beginPath();
      backdropCtx.moveTo(x, y);
      backdropCtx.lineTo(x, y - 34);
      backdropCtx.stroke();
      backdropCtx.fillStyle = PALETTE.lanternWarm;
      backdropCtx.fillRect(x - 2, y - 40, 4, 6);
    }
  }

  function paintPier() {
    const deckY = HARBOR.deckY;
    const deck = backdropCtx.createLinearGradient(0, deckY, 0, FIELD.height);
    deck.addColorStop(0, PALETTE.pierEdge);
    deck.addColorStop(0.14, PALETTE.pierDeck);
    deck.addColorStop(1, PALETTE.pierShadow);
    backdropCtx.fillStyle = deck;
    backdropCtx.fillRect(0, deckY, FIELD.width, FIELD.height - deckY);
    // Planks across the pier, darker toward the water.
    for (let y = deckY + 10; y < FIELD.height; y += 26) {
      backdropCtx.fillStyle = 'rgba(20,13,7,0.35)';
      backdropCtx.fillRect(0, y, FIELD.width, 3);
      for (let x = (y * 7) % 120; x < FIELD.width; x += 120) {
        backdropCtx.fillStyle = 'rgba(120,90,56,0.28)';
        backdropCtx.fillRect(x, y + 3, 3, 23);
      }
    }
    // The edge beam the keeper walks behind, and its shadow into the water.
    backdropCtx.fillStyle = PALETTE.pierEdge;
    backdropCtx.fillRect(0, deckY, FIELD.width, 9);
    // Lantern posts down the pier: the string lights hang between them.
    const spacing = FIELD.width / (HARBOR.lanternPostCount - 1);
    for (let i = 0; i < HARBOR.lanternPostCount; i += 1) {
      const x = i * spacing;
      lanternPosts.push({ x, height: 74 + (i % 2) * 12 });
      backdropCtx.fillStyle = PALETTE.post;
      backdropCtx.fillRect(x - 4, deckY - 70, 8, 74);
      backdropCtx.fillStyle = PALETTE.post;
      backdropCtx.fillRect(x - 12, deckY - 76, 24, 6);
    }
    for (let i = 0; i < lanternPosts.length - 1; i += 1) {
      const a = lanternPosts[i];
      const b = lanternPosts[i + 1];
      const count = 5;
      for (let j = 1; j <= count; j += 1) {
        const t = j / (count + 1);
        stringLights.push({ x: a.x + (b.x - a.x) * t, y: deckY - 64 - Math.sin(t * Math.PI) * 22, phase: (i * 3 + j) * 0.7 });
      }
    }
  }

  /** The animated sea: layered sine ribbons from the horizon to the pier, plus reflections. */
  function drawSea(t) {
    const top = HARBOR.seaTopY;
    const bottom = HARBOR.deckY;
    const bands = [
      { color: PALETTE.seaDeep, y: top, amp: 6, speed: 0.22, freq: 0.012 },
      { color: PALETTE.seaMid, y: top + 60, amp: 8, speed: 0.3, freq: 0.016 },
      { color: PALETTE.seaTop, y: top + 130, amp: 10, speed: 0.4, freq: 0.02 },
    ];
    ctx.fillStyle = PALETTE.seaDeep;
    ctx.fillRect(0, top, FIELD.width, bottom - top);
    for (const band of bands) {
      ctx.fillStyle = band.color;
      ctx.beginPath();
      ctx.moveTo(0, bottom);
      for (let x = 0; x <= FIELD.width; x += 20) {
        ctx.lineTo(x, band.y + Math.sin(x * band.freq + t * band.speed) * band.amp);
      }
      ctx.lineTo(FIELD.width, bottom);
      ctx.closePath();
      ctx.fill();
    }
    // Foam crests near the waterline under the pier, and pale reflection columns under the lanterns.
    ctx.strokeStyle = 'rgba(207,228,242,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      const y = top + 24 + i * 16;
      ctx.beginPath();
      for (let x = 0; x <= FIELD.width; x += 24) {
        const wave = Math.sin(x * 0.02 + t * (0.5 + i * 0.05) + i) * (3 + i);
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
    for (const post of lanternPosts) {
      ctx.fillStyle = 'rgba(255,196,92,0.06)';
      ctx.fillRect(post.x - 18, top + 10, 36, bottom - top - 10);
    }
  }

  /** Blit the cached backdrop and breathe the string lanterns to life over it. */
  function drawHarbor(t) {
    if (backdrop === null) buildBackdrop();
    ctx.drawImage(backdrop, 0, 0);
    // Stars twinkle on top of the flat backdrop; cheap and it animates the sky.
    for (const star of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(t * star.speed + star.phase);
      ctx.globalAlpha = star.base * twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(star.x, star.y, star.size, star.size);
      ctx.globalAlpha = 1;
    }
    for (const light of stringLights) {
      const glow = 0.72 + 0.28 * Math.sin(t * 1.6 + light.phase);
      const r = 5 + glow * 2;
      const halo = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, r * 5);
      halo.addColorStop(0, `rgba(255,208,120,${0.34 * glow})`);
      halo.addColorStop(1, 'rgba(255,208,120,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.lanternCore;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.lanternWarm;
      ctx.beginPath();
      ctx.arc(light.x, light.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const boat of boats) {
      const bob = Math.sin(t * 0.8 + boat.bob) * 2.4;
      ctx.fillStyle = 'rgba(255,206,120,0.85)';
      ctx.fillRect(boat.x - 1.5, boat.y - 40 + bob, 3, 3);
    }
  }

  /** Reduce the canvas' own size to the window and work out the scale-to-fit transform. */
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(320, Math.round(window.innerWidth * ratio));
    const height = Math.max(240, Math.round(window.innerHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** A client point (already offset by the canvas' box) into playfield pixels, for aiming. */
  function toField(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (clientX * ratio - view.x) / view.scale,
      y: (clientY * ratio - view.y) / view.scale,
    };
  }

  /** A cached font assignment, so text drawing never rebuilds the same font string. */
  function setFont(size, family, weight = '') {
    const key = `${size}|${family ?? ''}|${weight}`;
    let cached = fonts.get(key);
    if (cached === undefined) {
      const face = family === undefined ? fontOf(size) : fontOf(size, family);
      cached = weight === '' ? face : `${weight} ${face}`;
      fonts.set(key, cached);
    }
    ctx.font = cached;
  }

  /** Draw a line of text; `align` is the canvas textAlign, `baseline` the textBaseline. */
  function text(value, x, y, size, color, align = 'left', baseline = 'alphabetic', family, weight = '') {
    setFont(size, family, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(value, x, y);
  }

  /** Begin a frame: clear to the backdrop colour and set the fit transform. */
  function begin(t) {
    time.t = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHarbor(t);
    drawSea(t);
  }

  /** Add a screen-shake offset around the rest of a frame; `amount` in playfield pixels. */
  function shake(amount, t) {
    if (amount <= 0) return;
    const ox = Math.sin(t * 61) * amount;
    const oy = Math.cos(t * 74) * amount * 0.7;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + ox * view.scale, view.y + oy * view.scale);
  }

  /** Draw the lantern keeper: cloak, hat, and a lantern whose flame leans toward the aim point. */
  function drawPlayer(player, t) {
    const blinking = player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0;
    const x = player.x;
    const feet = player.y;
    ctx.save();
    ctx.translate(x, feet);
    const lean = Math.sin(player.walking * 0.18) * 3;
    ctx.rotate(lean * 0.01);
    if (blinking) ctx.globalAlpha = 0.45;
    // Long shadow on the deck.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.quadraticCurveTo(-26, -40, -8, -52);
    ctx.lineTo(10, -52);
    ctx.quadraticCurveTo(28, -40, 22, 0);
    ctx.closePath();
    ctx.fill();
    // Belt.
    ctx.fillStyle = PALETTE.playerDark;
    ctx.fillRect(-20, -20, 42, 7);
    // Head and wide-brim hat.
    ctx.fillStyle = '#e8c39e';
    ctx.beginPath();
    ctx.arc(0, -58, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerDark;
    ctx.beginPath();
    ctx.ellipse(0, -66, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -74, 12, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    if (player.hurtFlash > 0) {
      ctx.globalAlpha = player.hurtFlash * 0.7;
      ctx.fillStyle = PALETTE.bad;
      ctx.beginPath();
      ctx.arc(0, -40, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = blinking ? 0.45 : 1;
    }
    ctx.restore();
    // The lantern arm: raised toward the aim, so the keeper reads as aiming.
    const aimAngle = Math.atan2(player.aimY - (feet - 52), player.aimX - x);
    const reach = 22;
    const lx = x + Math.cos(aimAngle) * reach;
    const ly = feet - 52 + Math.sin(aimAngle) * reach;
    const flicker = 0.86 + 0.14 * Math.sin(t * 9 + player.lanternPhase) + 0.05 * Math.sin(t * 27);
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 60 * flicker);
    glow.addColorStop(0, `rgba(255,214,130,${0.5 * flicker})`);
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 60 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerDark;
    ctx.fillRect(lx - 6, ly - 8, 12, 4);
    ctx.fillRect(lx - 5, ly - 4, 10, 16);
    ctx.fillStyle = PALETTE.lanternWarm;
    ctx.beginPath();
    ctx.arc(lx, ly + 4, 6 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.lanternCore;
    ctx.beginPath();
    ctx.arc(lx, ly + 4, 3, 0, Math.PI * 2);
    ctx.fill();
    // Shields from Oilskin read as a ring of candles around the keeper.
    if (player.shields > 0) {
      ctx.strokeStyle = 'rgba(127,227,161,0.8)';
      ctx.lineWidth = 2;
      for (let i = 0; i < player.shields; i += 1) {
        const phase = t * 1.4 + (i / player.shields) * Math.PI * 2;
        const sx = x + Math.cos(phase) * 34;
        const sy = feet - 46 + Math.sin(phase) * 18;
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.ok;
        ctx.fill();
      }
    }
  }

  /** Draw one storm sprite: the silhouette and color are the species, the flash is its damage. */
  function drawEnemy(enemy, t) {
    const bob = Math.sin(t * 3 + enemy.wobble) * (enemy.kind === 'drifter' ? 5 : 3);
    ctx.save();
    ctx.translate(enemy.x, enemy.y + bob);
    if (enemy.telegraph > 0) {
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(enemy.telegraph * 18));
      ctx.strokeStyle = `rgba(255,120,92,${pulse})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 12 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (enemy.kind === 'drifter') drawDrifter(enemy, t);
    else if (enemy.kind === 'dasher') drawDasher(enemy, t);
    else if (enemy.kind === 'splitter') drawSplitter(enemy, t);
    else if (enemy.kind === 'minnow') drawMinnow(enemy, t);
    else if (enemy.kind === 'brute') drawBrute(enemy, t);
    else if (enemy.kind === 'spitter') drawSpitter(enemy, t);
    else if (enemy.kind === 'boss') drawBoss(enemy, t);
    if (enemy.hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = enemy.hitFlash * 0.9;
      ctx.fillStyle = PALETTE.white;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
    drawHealthPip(enemy);
  }

  /** A gloom jellyfish: a bell with trailing tentacles, softly glowing. */
  function drawDrifter(enemy, t) {
    const r = enemy.radius;
    const glow = ctx.createRadialGradient(0, -r * 0.2, 2, 0, 0, r * 1.8);
    glow.addColorStop(0, 'rgba(169,139,255,0.34)');
    glow.addColorStop(1, 'rgba(169,139,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.jelly;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.15, r, r * 0.82, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.jellyGlow;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.3, r * 0.5, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.jelly;
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * (r * 0.36), r * 0.45);
      for (let seg = 1; seg <= 3; seg += 1) {
        const sway = Math.sin(t * 3 + i + seg * 0.8) * 6;
        ctx.lineTo(i * (r * 0.36) + sway, r * 0.45 + seg * (r * 0.42));
      }
      ctx.stroke();
    }
  }

  /** A gust bat: a broad winged wedge, wings flaring while it winds up a dash. */
  function drawDasher(enemy, t) {
    const r = enemy.radius;
    const flap = Math.sin(t * 12 + enemy.wobble) * 0.5;
    ctx.fillStyle = PALETTE.batWing;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * r * 1.4, -r * 0.6 + flap * 8, side * r * 1.7, r * 0.4);
      ctx.quadraticCurveTo(side * r * 0.9, r * 0.4, 0, r * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.bat;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.6, r * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Two bright eyes read as "incoming" at a glance.
    ctx.fillStyle = PALETTE.warn;
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.15, 3.4, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -r * 0.15, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A brine spawnling: a lumpy body that will burst into two minnows. */
  function drawSplitter(enemy, t) {
    const r = enemy.radius;
    ctx.fillStyle = PALETTE.spawnling;
    ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const wobble = 1 + 0.16 * Math.sin(angle * 4 + t * 4);
      const px = Math.cos(angle) * r * wobble;
      const py = Math.sin(angle) * r * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.3, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A brine minnow: the fast shard a spawnling leaves behind. */
  function drawMinnow(enemy) {
    const r = enemy.radius;
    ctx.fillStyle = PALETTE.minnow;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.7, r);
    ctx.lineTo(-r * 0.7, r);
    ctx.closePath();
    ctx.fill();
  }

  /** A barnacle brute: a square, plated slab, front-armoured so hits must come from the side. */
  function drawBrute(enemy, t) {
    const r = enemy.radius;
    ctx.fillStyle = PALETTE.brute;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.8);
    ctx.lineTo(r, -r * 0.8);
    ctx.lineTo(r, r * 0.8);
    ctx.lineTo(-r, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.brutePlate;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.arc(i * r * 0.5, 0, r * 0.24 + Math.sin(t * 4 + i) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = PALETTE.urchinSpike;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.8);
    ctx.lineTo(r, -r * 0.8);
    ctx.stroke();
    ctx.fillStyle = PALETTE.warn;
    ctx.fillRect(-r * 0.5, -r * 0.5, r, 4);
  }

  /** A spitting urchin: a spiky ball that lobs brine globs from beyond the pier. */
  function drawSpitter(enemy, t) {
    const r = enemy.radius;
    ctx.strokeStyle = PALETTE.urchinSpike;
    ctx.lineWidth = 3;
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 + t * 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * r * 0.7, Math.sin(angle) * r * 0.7);
      ctx.lineTo(Math.cos(angle) * r * 1.5, Math.sin(angle) * r * 1.5);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.urchin;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.glob;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The Mother of Squalls: a storm crown around a wide, tentacled bell. */
  function drawBoss(enemy, t) {
    const r = enemy.radius;
    const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.1);
    aura.addColorStop(0, 'rgba(196,107,214,0.32)');
    aura.addColorStop(1, 'rgba(196,107,214,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
    // Tentacles sweeping beneath.
    ctx.strokeStyle = PALETTE.bossTentacle;
    ctx.lineWidth = 10;
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * (r * 0.24), r * 0.5);
      for (let seg = 1; seg <= 4; seg += 1) {
        const sway = Math.sin(t * 1.6 + i * 0.7 + seg) * 16;
        ctx.lineTo(i * (r * 0.24) + sway, r * 0.5 + seg * (r * 0.36));
      }
      ctx.stroke();
    }
    // The bell.
    ctx.fillStyle = PALETTE.boss;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r, r * 0.86, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    // A storm crown: spikes around the dome.
    ctx.fillStyle = PALETTE.bossTentacle;
    for (let i = 0; i < 9; i += 1) {
      const angle = Math.PI + (i / 8) * Math.PI;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r * 0.9;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(angle) * 22, py + Math.sin(angle) * 22);
      ctx.lineTo(px + Math.cos(angle + 0.5) * 12, py + Math.sin(angle + 0.5) * 12);
      ctx.closePath();
      ctx.fill();
    }
    // A bright core that pulses with her hit points.
    const pulse = 0.6 + 0.4 * Math.sin(t * 4);
    ctx.fillStyle = PALETTE.bossCore;
    ctx.globalAlpha = 0.7 + pulse * 0.3;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.24, r * 0.4, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** A thin health bar over a wounded elite, so the keeper can see a brute still standing. */
  function drawHealthPip(enemy) {
    if (enemy.hp >= enemy.maxHp) return;
    if (enemy.kind === 'boss') return;
    const width = enemy.radius * 1.8;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 14, width, 4);
    ctx.fillStyle = PALETTE.warn;
    ctx.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 14, width * Math.max(0, enemy.hp / enemy.maxHp), 4);
  }

  /** An ember bolt: a hot core with a comet tail leaning back along its flight. */
  function drawBolt(bolt) {
    const len = 20;
    const angle = Math.atan2(bolt.vy, bolt.vx);
    ctx.save();
    ctx.translate(bolt.x, bolt.y);
    ctx.rotate(angle);
    const tail = ctx.createLinearGradient(-len, 0, bolt.radius, 0);
    tail.addColorStop(0, 'rgba(255,154,60,0)');
    tail.addColorStop(1, 'rgba(255,212,121,0.9)');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(0, -bolt.radius * 0.8);
    ctx.lineTo(0, bolt.radius * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = BOLT.radius > 0 ? PALETTE.bolt : PALETTE.bolt;
    ctx.beginPath();
    ctx.arc(0, 0, bolt.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.boltCore;
    ctx.beginPath();
    ctx.arc(0, 0, bolt.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** An enemy brine glob: a wobbling green blob with a dark rim. */
  function drawEnemyShot(shot, t) {
    ctx.fillStyle = PALETTE.glob;
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,60,30,0.6)';
    ctx.beginPath();
    ctx.arc(shot.x + 2, shot.y + 2, shot.radius * 0.4 + Math.sin(t * 8) * 1, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A dropped ember: a small warm coal, brighter the more it is worth. */
  function drawEmber(drop, t) {
    const bob = Math.sin(t * 4 + drop.bob) * 2.5;
    const y = drop.y + bob;
    const glow = ctx.createRadialGradient(drop.x, y, 1, drop.x, y, EMBER_PICKUP.radius * 3);
    glow.addColorStop(0, 'rgba(255,154,60,0.45)');
    glow.addColorStop(1, 'rgba(255,154,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(drop.x, y, EMBER_PICKUP.radius * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = drop.value >= 15 ? PALETTE.gold : PALETTE.ember;
    ctx.beginPath();
    ctx.arc(drop.x, y, drop.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.lanternCore;
    ctx.beginPath();
    ctx.arc(drop.x - 2, y - 2, drop.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  /** A heart: the pickup that lights a dark lantern and grants a life. */
  function drawHeart(drop, t) {
    const y = drop.y + Math.sin(t * 4 + drop.bob) * 2.5;
    ctx.save();
    ctx.translate(drop.x, y);
    ctx.fillStyle = PALETTE.bad;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.bezierCurveTo(-16, -2, -10, -16, 0, -8);
    ctx.bezierCurveTo(10, -16, 16, -2, 0, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(-5, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** An oil drum: heals one lantern without spending the run's income. */
  function drawOil(drop, t) {
    const y = drop.y + Math.sin(t * 4 + drop.bob) * 2.5;
    ctx.save();
    ctx.translate(drop.x, y);
    ctx.fillStyle = '#3a4a2c';
    ctx.fillRect(-10, -13, 20, 26);
    ctx.fillStyle = '#6f8a4c';
    ctx.fillRect(-10, -13, 20, 6);
    ctx.fillStyle = PALETTE.lanternWarm;
    ctx.beginPath();
    ctx.arc(0, 3, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Draw a drop by kind. */
  function drawDrop(drop, t) {
    if (drop.kind === DROP_EMBER) drawEmber(drop, t);
    else if (drop.kind === DROP_HEART) drawHeart(drop, t);
    else if (drop.kind === DROP_OIL) drawOil(drop, t);
  }

  /** Draw one particle, by shape. */
  function drawParticle(p) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = p.shape === SHAPE_SMOKE ? alpha * 0.5 : Math.min(1, alpha * 1.3);
    if (p.glow) ctx.globalCompositeOperation = 'lighter';
    if (p.shape === SHAPE_RING) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3 * alpha + 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 1.2), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === SHAPE_STREAK) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, p.size * 0.6);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.shape === SHAPE_SHARD) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    } else if (p.shape === SHAPE_SMOKE) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 1.2), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.glow) ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** Draw every live particle and floating line from the effects system. */
  function drawEffects(effects) {
    const list = effects.particles;
    for (let i = 0; i < list.length; i += 1) if (list[i].active) drawParticle(list[i]);
    const lines = effects.floaters;
    for (let i = 0; i < lines.length; i += 1) {
      const f = lines[i];
      if (!f.active) continue;
      const alpha = Math.min(1, f.life / f.maxLife * 1.6);
      ctx.globalAlpha = alpha;
      setFont(f.size, FONT);
      ctx.font = floaterFont(f.size, f.weight);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x + 2, f.y + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  /** A soft radial light, used for the lantern glow over the sea and the nova flash. */
  function radialGlow(x, y, radius, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  resize();
  return {
    ctx,
    view,
    resize,
    toField,
    begin,
    shake,
    drawHarbor,
    drawSea,
    drawPlayer,
    drawEnemy,
    drawBolt,
    drawEnemyShot,
    drawDrop,
    drawEffects,
    text,
    setFont,
    radialGlow,
    get time() {
      return time.t;
    },
  };
}

/** The boon tints, re-exported so the HUD can tint chips without importing config directly. */
export { BOON_TINTS, FONT, PLAYER, ENEMY_KINDS, FIELD };
