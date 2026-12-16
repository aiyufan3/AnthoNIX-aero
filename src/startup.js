// The startup screen: the logo and the name in deep water, then bubbles rise towards the light and the desktop
// comes up. With a sound it waits for a press, because a browser plays a sound only after one; without, it runs at
// once. A press while it runs, or Escape at any time, goes straight to the desktop. The page draws its first
// picture with the screen already in it, Enter button included.
import { field } from './bubbles.js';

/**
 * In seconds from the start: when the first four bubbles show, when the rest set off, when the logo catches the
 * light and when the desktop comes up. With the sound they fall on what can be heard: four bubbles, the first
 * chime, its end.
 */
const WITH_SOUND = {
  lead: [0.6, 0.78, 1.02, 1.32],
  rest: [1.1, 3.6],
  glint: 2.79,
  leave: 4.8,
};
const QUIET = {
  lead: [0.1, 0.24, 0.42, 0.64],
  rest: [0.2, 1.3],
  glint: 0.9,
  leave: 2.2,
};
/** Without movement there is less to wait for. */
const STILL_LEAVE = 1.5;
/** A sound that has not begun by then would come too late, so it is left out. In milliseconds. */
export const SOUND_WAIT = 1000;
/** As long as the fade in startup.css, in milliseconds. */
const FADE = 500;
const SKIP = ['Enter', ' ', 'Escape'];

/** The first four, in the middle, where the eye is. @type {Omit<import('./bubbles.js').Bubble, 'delay'>[]} */
const LEAD = [
  { x: 47, size: 36, rise: 3.6, sway: -8 },
  { x: 54, size: 24, rise: 3.9, sway: 7 },
  { x: 41, size: 18, rise: 4.2, sway: 6 },
  { x: 59, size: 30, rise: 3.7, sway: -7 },
];

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** @param {import('./bubbles.js').Bubble} bubble @param {string} [kind] */
function draw({ x, size, delay, rise, sway }, kind = '') {
  const node = document.createElement('span');
  node.className = `bubble ${kind}`.trim();
  node.style.setProperty('--x', `${x}%`);
  node.style.setProperty('--size', `${size}px`);
  node.style.setProperty('--delay', `${delay}s`);
  node.style.setProperty('--rise', `${rise}s`);
  node.style.setProperty('--sway', `${sway}px`);
  return node;
}

/** The sounds that have begun to play. */
const begun = new WeakSet();

/** Plays a sound now or not at all. @param {HTMLAudioElement} audio */
function play(audio) {
  audio.addEventListener('playing', () => begun.add(audio), { once: true });
  audio.play().catch(() => {});
  setTimeout(() => {
    if (begun.has(audio)) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }, SOUND_WAIT);
}

/**
 * Lets a sound die away in a moment; one that has not begun yet never will. A phone that keeps the volume to itself
 * stops it at the end.
 * @param {HTMLAudioElement} audio
 */
function hush(audio) {
  if (!begun.has(audio)) {
    audio.pause();
    return;
  }
  let steps = 8;
  const step = () => {
    audio.volume = Math.max(0, audio.volume - 0.125);
    if ((steps -= 1) > 0 && !audio.paused) setTimeout(step, 50);
    else audio.pause();
  };
  step();
}

/**
 * @param {HTMLElement} layer The startup screen in the page.
 * @param {{ sound: string | null }} config
 * @returns {Promise<boolean>} Settles once the desktop can be used: true when it was last asked by the keyboard.
 */
export function startup(layer, { sound }) {
  const rest = /** @type {HTMLElement[]} */ ([
    ...document.body.children,
  ]).filter((node) => node !== layer);
  for (const node of rest) node.inert = true;

  const audio = sound ? new Audio(new URL(sound, document.baseURI).href) : null;
  if (audio) audio.preload = 'auto';
  const times = audio ? WITH_SOUND : QUIET;
  const [from, to] = times.rest;
  const water = document.createElement('div');
  water.className = 'startup-water';
  water.append(
    ...LEAD.map((bubble, i) =>
      draw({ ...bubble, delay: times.lead[i] }, 'lead'),
    ),
    ...field(22, { seed: 7, from, to }).map((bubble) => draw(bubble)),
  );
  layer.prepend(water);
  layer.style.setProperty('--glint', `${times.glint}s`);

  return new Promise((resolve) => {
    let timer = 0;
    let byKeys = false;
    let button = layer.querySelector('.startup-enter');

    /** Heard wherever the focus is, even when a Tab has taken it off the screen. @param {KeyboardEvent} event */
    const onKey = (event) => {
      byKeys = true;
      if (event.repeat || event.isComposing) return;
      const { state } = layer.dataset;
      if (state === 'leaving' || !SKIP.includes(event.key)) return;
      // While it waits, Escape skips it, and Enter or Space start it wherever the focus has gone; on the button
      // they are the button's own.
      if (state === 'ready' && event.key !== 'Escape') {
        if (event.target === button) return;
        event.preventDefault();
        rise();
        return;
      }
      event.preventDefault();
      leave(true);
    };
    const done = () => {
      if (!layer.isConnected) return;
      document.removeEventListener('keydown', onKey, true);
      layer.remove();
      for (const node of rest) node.inert = false;
      resolve(byKeys);
    };
    /** @param {boolean} skipped */
    const leave = (skipped) => {
      if (layer.dataset.state === 'leaving') return;
      clearTimeout(timer);
      if (skipped && audio) hush(audio);
      layer.dataset.state = 'leaving';
      layer.addEventListener('transitionend', (event) => {
        if (event.target === layer) done();
      });
      // A page in the background may never run the fade.
      setTimeout(done, FADE + 100);
    };
    const rise = () => {
      layer.dataset.state = 'rising';
      layer.focus({ preventScroll: true });
      if (audio) play(audio);
      timer = window.setTimeout(
        () => leave(false),
        (still.matches ? STILL_LEAVE : times.leave) * 1000,
      );
    };

    document.addEventListener('keydown', onKey, true);
    layer.addEventListener('click', (event) => {
      // A click from the keyboard or a screen reader has no count.
      byKeys = event.detail === 0;
      // The second click of a double click would end what the first began.
      if (event.detail > 1) return;
      if (layer.dataset.state === 'ready') rise();
      else leave(true);
    });

    if (!audio) {
      button?.remove();
      rise();
      return;
    }
    if (!(button instanceof HTMLButtonElement)) {
      button = document.createElement('button');
      button.className = 'startup-enter';
      button.textContent = 'Enter';
      layer.querySelector('.startup-card')?.append(button);
    }
    layer.dataset.state = 'ready';
    /** @type {HTMLButtonElement} */ (button).focus({ preventScroll: true });
  });
}
