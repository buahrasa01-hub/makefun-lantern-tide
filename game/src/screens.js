// screens.js — the names of the game's screens, shared by the loop, the HUD and the staged scenes.
//
// Keeping these five strings in their own tiny module means main.js can list the rules modules first
// in its import graph, without forcing the drawing code to load just to know which screen is up.

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_BOONS = 'boons';
export const SCREEN_OVER = 'over';

/** Every screen the loop can show, in story order: start, play, draft, pause, finish. */
export const SCREENS = [SCREEN_TITLE, SCREEN_PLAY, SCREEN_BOONS, SCREEN_PAUSED, SCREEN_OVER];

/** True when `screen` is one of the five the loop draws. */
export function isScreen(name) {
  return SCREENS.includes(name);
}
