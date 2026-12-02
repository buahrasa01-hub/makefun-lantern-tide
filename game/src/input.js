// input.js — keyboard and pointer input, turned into the few things the game asks for each frame.
//
// Held keys give a steering direction (a smooth analog value for the keeper's walk); one-shot
// presses (start, pause, restart, mute, a boon pick) are queued as bit flags the loop takes once,
// so a press between two frames is never lost and never counted twice. The mouse gives an aim point
// in playfield coordinates and a held "fire" state.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
/** Boon picks are a small number, not a bit: they are taken as a separate queued value. */
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter', 'NumpadEnter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const BOON_KEYS = new Map([
  ['Digit1', 1],
  ['Numpad1', 1],
  ['Digit2', 2],
  ['Numpad2', 2],
  ['Digit3', 3],
  ['Numpad3', 3],
]);

/**
 * Attach listeners to `window` (keys, pointer position and buttons) and `target` (the canvas that
 * receives the pointer), and return the readers the loop uses. The aim point is reported in logical
 * playfield pixels: `toField` maps a client point through the renderer's current view transform,
 * so a window at any size aims at the pixel under the cursor.
 */
export function createInput(target, toField) {
  let leftHeld = false;
  let rightHeld = false;
  let firing = false;
  let mouseDown = false;
  let actions = 0;
  let boonPick = 0;
  let clicks = 0;
  const pointer = { x: 640, y: 400, inside: false };

  const fieldPoint = (event) => {
    const rect = target.getBoundingClientRect();
    const point = toField(event.clientX - rect.left, event.clientY - rect.top);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.inside = true;
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      // Held keys repeat: refresh the held state but never queue a one-shot twice.
      if (LEFT.has(event.code)) leftHeld = true;
      else if (RIGHT.has(event.code)) rightHeld = true;
    } else if (LEFT.has(event.code)) leftHeld = true;
    else if (RIGHT.has(event.code)) rightHeld = true;
    else if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (RESTART.has(event.code)) actions |= ACTION_RESTART;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else if (BOON_KEYS.has(event.code)) boonPick = BOON_KEYS.get(event.code);
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) leftHeld = false;
    else if (RIGHT.has(event.code)) rightHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    leftHeld = false;
    rightHeld = false;
    firing = false;
    mouseDown = false;
  });
  window.addEventListener('pointermove', fieldPoint);
  target.addEventListener('pointerdown', (event) => {
    fieldPoint(event);
    mouseDown = true;
    firing = true;
    target.setPointerCapture?.(event.pointerId);
    // A click is also a confirm press on the title, over and boon screens; the loop decides.
    actions |= ACTION_CONFIRM;
    clicks += 1;
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
    firing = false;
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());
  target.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both: the keeper's walk direction. */
    moveAxis() {
      return (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
    },
    /** Whether the fire button is held (mouse button, or the space bar as a fallback). */
    isFiring() {
      return firing || mouseDown;
    },
    /** The aim point in playfield pixels, and whether the pointer is over the canvas. */
    aim() {
      return pointer;
    },
    /** The one-shot key presses since the last call, as ACTION_* bits. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The boon slot (1..3) picked since the last call, or 0; cleared by the call. */
    takeBoonPick() {
      const taken = boonPick;
      boonPick = 0;
      return taken;
    },
    /** How many pointer presses landed since the last call; cleared by the call. */
    takeClicks() {
      const taken = clicks;
      clicks = 0;
      return taken;
    },
  };
}
