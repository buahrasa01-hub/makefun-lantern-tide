# Lantern Tide

[![make.fun](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/buahrasa01-hub/makefun-lantern-tide/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/buahrasa01-hub/makefun-lantern-tide/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

A complete, original canvas-2D arcade game. You are the lantern keeper of a night harbor pier. Storm sprites drift in from the sea; you walk the boards, aim with the mouse, and hold down the left button to throw ember bolts. Hold the line for twelve waves, beat the Mother of Squalls every fourth wave, then carry the watch into the endless tide.

Everything is drawn in code and every sound is synthesized with WebAudio. There are no image, font, audio, or network dependencies.

## Play

Open `game/index.html` in a modern desktop browser, or run the included development server:

```sh
node serve.ts
# http://localhost:8080
```

The game is a plain static page: no install step, no build step, and it also works from a local static-file URL where browser module policy allows it.

## Controls

| Input | Action |
| --- | --- |
| `A` / `D`, `←` / `→` | Walk the pier |
| Mouse | Aim the lantern and ember bolts |
| Hold left mouse button | Fire |
| `1` / `2` / `3` or click | Pick an Ember Boon |
| `P` / `Esc` | Pause and resume |
| `R` | Restart the run |
| `M` | Mute or unmute synthesized sound |
| `Enter` / click | Start from the title, restart from game over |

## How the arcade works

**Tide Combo.** Every kill adds to a chain that pays a multiplier from x1 to x8 and decays when you stop killing. Kills close to the keeper count as **risky**: they add two chain steps, light the combo meter white and pay an extra risk multiplier. Score pays for proximity.

**Ember Boons.** After each wave a 1-of-3 draft appears over the harbor. Boons stack, and every pick is listed in the left-side **Ember Boons** panel:

- **Twin Wick** adds a bolt to each shot.
- **Long Wick** makes bolts pierce extra bodies.
- **Brighter Flame** raises bolt damage.
- **Oilskin** adds a shield, which soaks a hit before a lantern is spent.
- **Swift Boots** raises walk speed.
- **Magnet Charm** pulls loose embers toward you.
- **Slow Tide** scales the storm's speed down.
- **Ember Nova** periodically burns a ring around the keeper.
- **Quick Load** shortens the reload.
- **Harbor Ward** lengthens invulnerability after a hit.

**Waves and bosses.** Twelve hand-tuned waves escalate through five storm species, followed by an endless mode. Every fourth wave brings **Mother of Squalls**, with a named health bar and telegraphed attacks: Squall Volley, Spawn Spray, Tide Rush and Gloom Ring. Her health scales into endless.

**Embers and drops.** Kills drop embers that bank for score. Hearts restore a lantern and oil drums add a shield. The keeper blinks during invulnerability, enemy hits flash and knock back, and every lost life has a visible cause.

## Storm bestiary

| Creature | Silhouette and behavior |
| --- | --- |
| **Gloom Jelly** | Soft bell and trailing arms; sways down toward the deck. |
| **Gust Bat** | Wide wings; flares, telegraphs, then dashes at the keeper. |
| **Brine Spawnling** | Split shell that breaks into two fast minnows. |
| **Barnacle Brute** | Heavy plated body with front armor and an elite health pip. |
| **Spitting Urchin** | Spiked offshore battery that lobs telegraphed brine globs. |
| **Mother of Squalls** | Crowned tentacled boss with a storm aura and four attack patterns. |

## Presentation

The fixed 1280x720 playfield is scaled to fit the window. The harbor is a layered parallax night scene: gradient sky, twinkling stars, moon, distant boats, string lanterns, animated sea bands, reflections and a plank pier. Combat adds muzzle glow, comet-tail bolts, impact rings, shards, splashes, smoke, screen shake and floating score text.

The HUD is always present during play: **SCORE** at top center, **LANTERNS** in the upper-right, a large **WAVE** number on the left, the **TIDE COMBO** multiplier and decay bar under the score, the **Ember Boons** list down the left, and live run stats plus a boss health bar on the right.

## Deterministic screenshot scenes

The page supports staged scenes through the query string:

```text
?shot=start&seed=1
?shot=play&seed=1
?shot=boons&seed=1
?shot=boss&seed=1
?shot=end&seed=1
```

Each scene is built through the game's real state, entities, HUD, overlays and renderer. After twelve frames it sets `window.__shotReady = true`. `shots.json` lists the five intended captures. The same seed always produces the same scene. Without a `shot` parameter, the game runs normally.

## Source map

| File | Responsibility |
| --- | --- |
| `game/src/main.js` | Boot, URL seed/scene selection, fixed-step loop, screen switching, DOM status. |
| `game/src/config.js` | Field size, harbor geometry, rules, enemy stats, palette, storage keys. |
| `game/src/rng.js` | Deterministic mulberry32 stream and random helpers. |
| `game/src/input.js` | Keyboard, pointer aim, held fire, queued actions and boon picks. |
| `game/src/audio.js` | All WebAudio sound effects and mute persistence. |
| `game/src/entities.js` | Pooled player, enemy, projectile and pickup factories and behaviors. |
| `game/src/waves.js` | Wave plans, difficulty curve, lane layouts and boss attack plans. |
| `game/src/boons.js` | Ember Boon table, drafting, stacking and effects. |
| `game/src/run.js` | Score, lives, Tide Combo, collisions, waves, pickups and game-over rules. |
| `game/src/particles.js` | Pooled particles, rings, shards, smoke, splashes and floating text. |
| `game/src/presentation.js` | Maps run events to effects, audio, screen shake and floating score. |
| `game/src/render.js` | Procedural harbor backdrop, sea, keeper, enemies, bosses, bolts and drops. |
| `game/src/hud.js` | Always-on HUD, title, pause, Ember Boons draft and game-over screens. |
| `game/src/shots.js` | Deterministic staging for the five screenshot scenes. |

## Hand-in

`main.ts` copies `game/` and `screenshots/` into `MAKEFUN_OUTPUT_DIR` (default `/output`), then writes a deterministic `dossier.json` through the vendored make.fun library:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

The dossier applies the competition caps: 160 KiB of source text, four screenshots of 256 KiB each, 993 game files, 48 MiB total, and 1,000-byte game paths.

## License

MIT. See `LICENSE`.
