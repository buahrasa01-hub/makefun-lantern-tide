// main.ts — the entry program for LANTERN TIDE (Node 22 and later, standard library only).
//
// The game is this directory's game/ folder: plain static files a browser loads offline
// (game/index.html and the ES modules under game/src/), with no library and no network request.
// This program copies game/ and screenshots/ from beside this file into the output directory
// (MAKEFUN_OUTPUT_DIR, /output under the grader) and writes dossier.json there, built by the
// vendored make.fun library so the summary bytes are exactly the library's.
//
// Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game for a browser with:
//   node serve.ts            (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/** The directory holding this file: game/ and screenshots/ live beside it. */
const HERE = fileURLToPath(new URL('.', import.meta.url));
/** Where the entry is handed in: /output under the grader, overridable for a local run. */
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's own caps: text_max_bytes shapes how much source the dossier's text holds; the rest
 * are the limits buildDossier refuses an entry for crossing. Keep these values literally in sync
 * with the competition kit so this run fails here, with a clear message, before the grader sees it.
 */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** The only screenshot extensions the entry may contain; anything else is a copy error. */
const SHOT_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

class EntryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EntryError';
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Count files and bytes below `root`, following no symlinks. */
function measureTree(root: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(path).size;
      }
    }
  };
  walk(root);
  return { files, bytes };
}

/** Fail early, and name the fix, when the source tree cannot make a valid entry. */
function preflight(): void {
  const game = join(HERE, 'game');
  const html = join(game, 'index.html');
  if (!isDirectory(game)) throw new EntryError(`missing game/ directory beside main.ts (looked in ${game})`);
  if (!existsSync(html)) throw new EntryError(`missing game/index.html (looked in ${html})`);
  const htmlText = readFileSync(html, 'utf8');
  if (!htmlText.includes('./src/main.js')) {
    throw new EntryError('game/index.html does not load ./src/main.js; the playable entry would be blank');
  }
  const tree = measureTree(game);
  if (tree.files > CAPS.game_max_files) {
    throw new EntryError(`game/ has ${tree.files} files, over the ${CAPS.game_max_files}-file cap`);
  }
  if (tree.bytes > CAPS.game_max_bytes) {
    throw new EntryError(`game/ is ${tree.bytes} bytes, over the ${CAPS.game_max_bytes}-byte cap`);
  }
  const screenshots = join(HERE, 'screenshots');
  if (existsSync(screenshots)) {
    const images = readdirSync(screenshots, { withFileTypes: true })
      .filter((entry) => entry.isFile() && SHOT_EXTENSIONS.has(basename(entry.name).slice(basename(entry.name).lastIndexOf('.')).toLowerCase()));
    if (images.length > CAPS.screenshots.max) {
      throw new EntryError(`screenshots/ has ${images.length} images, over the cap of ${CAPS.screenshots.max}`);
    }
  }
}

/** Remove only the two staged trees in `out`, so stale game files never leak into this entry. */
function cleanStagedTrees(out: string): void {
  for (const name of ['game', 'screenshots']) {
    rmSync(join(out, name), { recursive: true, force: true });
  }
}

/** Copy the entry's static files beside main.ts into the output directory, in a fixed order. */
function copyEntry(here: string, out: string): void {
  if (out === here) throw new EntryError('MAKEFUN_OUTPUT_DIR must differ from the source directory');
  mkdirSync(out, { recursive: true });
  cleanStagedTrees(out);
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
}

/**
 * Build the dossier from the copied tree and write it. buildDossier reads only directory listings,
 * the source text and each screenshot's head, and canonicalJson sorts every key, so the same tree
 * always writes the same bytes.
 */
function writeDossier(out: string, caps: DossierCaps): void {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json: ${dossier.length} bytes`);
}

function describeError(err: unknown): string {
  if (err instanceof EntryError || err instanceof DossierError) return err.message;
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  return String(err);
}

function main(): void {
  try {
    preflight();
    copyEntry(HERE, OUTPUT_DIR);
    writeDossier(OUTPUT_DIR, CAPS);
  } catch (err) {
    console.error(`main.ts: LANTERN TIDE was not handed in: ${describeError(err)}`);
    if (err instanceof DossierError) {
      console.error('main.ts: the dossier gate rejected the copied entry; fix the named cap before rerunning.');
    } else if (err instanceof EntryError) {
      console.error('main.ts: the source tree is incomplete; no partial entry was written.');
    }
    process.exitCode = 1;
    return;
  }
  console.log(`LANTERN TIDE handed in at ${OUTPUT_DIR}`);
  console.log(`  game:        ${relative(process.cwd(), join(OUTPUT_DIR, 'game')) || 'game'}`);
  console.log(`  screenshots: ${relative(process.cwd(), join(OUTPUT_DIR, 'screenshots')) || 'screenshots (optional)'}`);
}

main();
