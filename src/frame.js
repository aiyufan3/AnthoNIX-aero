// Moves and sizes one window: by its bar, its edges and the arrow keys. On a wide screen it floats, or fills a
// side or all of the desktop; on a phone it is a sheet with three heights.
import { onDrag } from './drag.js';
import { el } from './dom.js';
import {
  bringInside,
  cascade,
  dragOut,
  edgesAt,
  keepInReach,
  nextSheet,
  resize,
  sheetAt,
  sheetHeight,
  zoneAt,
  zoneRect,
} from './geometry.js';

/** @typedef {import('./geometry.js').Rect} Rect */
/** @typedef {import('./geometry.js').Zone} Zone */

/** @type {Record<string, string>} */
const CURSORS = {
  n: 'ns',
  s: 'ns',
  e: 'ew',
  w: 'ew',
  ne: 'nesw',
  sw: 'nesw',
  nw: 'nwse',
  se: 'nwse',
};
const CORNER = 18;
const WIDTH = 480;
/** How long the pointer rests at an edge before the window offers to fill that side. */
const DWELL = 140;
const KEY_STEP = 16;
/** @type {Record<string, import('./geometry.js').Point>} */
const ARROWS = {
  ArrowLeft: { x: -KEY_STEP, y: 0 },
  ArrowRight: { x: KEY_STEP, y: 0 },
  ArrowUp: { x: 0, y: -KEY_STEP },
  ArrowDown: { x: 0, y: KEY_STEP },
};

/** The layout of a phone. The stylesheets use the same width. */
export const phone = matchMedia('(width < 700px)');

/**
 * @param {HTMLElement} node The window.
 * @param {HTMLElement} bar
 * @param {object} options
 * @param {HTMLElement} options.desktop
 * @param {number} options.slot
 * @param {() => void} options.onAway A sheet was pulled off the screen.
 * @param {(large: boolean) => void} options.onSize Whether the window fills the desktop now.
 */
export function createFrame(node, bar, { desktop, slot, onAway, onSize }) {
  const area = () => ({ w: desktop.clientWidth, h: desktop.clientHeight });
  /** Until somebody moves or sizes it, a window is as high as what is in it and stands in the cascade. */
  const atFirst = () => cascade(slot, { w: WIDTH, h: 0 }, area());
  /** Where the window floats. On a screen too small for that it is drawn smaller or nearer, and this stays. @type {Rect} */
  let rect = atFirst();
  let sized = false;
  /** The desktop it was placed on. */
  let home = area();
  /** @type {Zone | null} */
  let zone = null;
  /** @type {import('./geometry.js').Sheet} */
  let sheet = 'half';

  const isLarge = () => (phone.matches ? sheet : zone) === 'full';
  /** @param {string} name @param {number | null} value */
  const set = (name, value) =>
    node.style.setProperty(`--${name}`, value === null ? 'auto' : `${value}px`);
  /** Where the window floats on the desktop as large as it is now. */
  function shown() {
    const now = area();
    const smaller = now.w < home.w || now.h < home.h;
    return smaller ? bringInside(rect, now) : keepInReach(rect, now);
  }
  function draw() {
    if (!sized) rect = atFirst();
    const at = zone ? zoneRect(zone, area()) : shown();
    set('x', at.x);
    set('y', at.y);
    set('w', at.w);
    set('h', zone || sized ? at.h : null);
    set('sheet', sheetHeight(sheet, area()));
    node.toggleAttribute('data-sized', sized);
    node.dataset.zone = zone ?? '';
    node.dataset.sheet = sheet;
    onSize(isLarge());
  }
  /** From now on the window keeps its height, whatever is in it and wherever it goes. */
  function fixHeight() {
    if (phone.matches) return;
    if (!sized) {
      const filled = zone;
      zone = null;
      draw();
      rect = { ...rect, h: node.getBoundingClientRect().height };
      sized = true;
      zone = filled;
    }
    rect = shown();
    home = area();
  }

  /** @param {PointerEvent} press */
  function dragFloating(press) {
    const before = { rect, zone, sized, home };
    fixHeight();
    const old = rect;
    const box = desktop.getBoundingClientRect();
    const start = { x: press.clientX - box.left, y: press.clientY - box.top };
    const from = zone ? dragOut(rect, zoneRect(zone, area()), start) : rect;
    zone = null;
    /** The side the pointer is at, since when, and the rectangle that shows it. The stylesheet shows that
     * rectangle only after the same moment. @type {{ zone: Zone, since: number, preview: HTMLElement } | null} */
    let offer = null;
    const withdraw = () => {
      offer?.preview.remove();
      offer = null;
    };
    return {
      /** @param {import('./geometry.js').Point} by */
      move(by) {
        rect = keepInReach(
          { ...from, x: from.x + by.x, y: from.y + by.y },
          area(),
        );
        draw();
        const side = zoneAt({ x: start.x + by.x, y: start.y + by.y }, area());
        if (side === (offer?.zone ?? null)) return;
        withdraw();
        if (!side) return;
        const preview = el('div', {
          class: 'snap-preview',
          'aria-hidden': 'true',
        });
        const place = zoneRect(side, area());
        for (const [name, value] of Object.entries(place))
          preview.style.setProperty(`--${name}`, `${value}px`);
        preview.style.zIndex = node.style.zIndex;
        node.before(preview);
        offer = { zone: side, since: performance.now(), preview };
      },
      /** @param {boolean} done */
      end(done) {
        const taken =
          offer && performance.now() - offer.since >= DWELL ? offer.zone : null;
        withdraw();
        if (!done) ({ rect, zone, sized, home } = before);
        else if (taken) {
          // Later it floats again where it was before this drag, not at the edge it was dragged to.
          rect = old;
          zone = taken;
        }
        draw();
      },
    };
  }

  function dragSheet() {
    const from = node.offsetHeight;
    let height = from;
    let speed = 0;
    let last = { y: 0, time: performance.now() };
    node.toggleAttribute('data-pulled', true);
    return {
      /** @param {import('./geometry.js').Point} by */
      move(by) {
        const time = performance.now();
        if (time > last.time) speed = (last.y - by.y) / (time - last.time);
        last = { y: by.y, time };
        height = Math.max(0, Math.min(from - by.y, area().h));
        set('sheet', height);
      },
      /** @param {boolean} done */
      end(done) {
        node.removeAttribute('data-pulled');
        // A finger that rested before it let go did not flick.
        if (performance.now() - last.time > 80) speed = 0;
        const rest = done ? sheetAt(height, speed, area()) : sheet;
        if (rest) sheet = rest;
        draw();
        if (!rest) onAway();
      },
    };
  }

  const stopBar = onDrag(bar, (press) =>
    phone.matches ? dragSheet() : dragFloating(press),
  );

  // One frame around the window takes hold of every edge; which one depends on where it is pressed.
  const rim = el('div', { class: 'window-rim', 'aria-hidden': 'true' });
  /** @param {PointerEvent} event */
  const edgesUnder = (event) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    const at = { x: event.clientX - left, y: event.clientY - top };
    return edgesAt(at, { w: width, h: height }, CORNER);
  };
  rim.addEventListener('pointermove', (event) => {
    if (event.buttons === 0)
      rim.style.cursor = `${CURSORS[edgesUnder(event)]}-resize`;
  });
  const stopRim = onDrag(rim, (press) => {
    const before = { rect, zone, sized, home };
    const edges = edgesUnder(press);
    fixHeight();
    const from = zone ? zoneRect(zone, area()) : rect;
    zone = null;
    return {
      move(by) {
        rect = resize(from, edges, by, area());
        draw();
      },
      end(done) {
        if (!done) ({ rect, zone, sized, home } = before);
        draw();
      },
    };
  });
  // First, so that the buttons lie over it.
  node.prepend(rim);

  function toggleLarge() {
    if (phone.matches) sheet = sheet === 'full' ? 'half' : 'full';
    else zone = zone === 'full' ? null : 'full';
    draw();
  }
  bar.addEventListener('dblclick', (event) => {
    if (event.target instanceof Element && !event.target.closest('button'))
      toggleLarge();
  });

  node.addEventListener('keydown', (event) => {
    const by = ARROWS[event.key];
    // Only while the window itself has the focus: inside it, the arrows belong to what is in it.
    if (
      !by ||
      event.target !== node ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return;
    event.preventDefault();
    if (phone.matches) {
      if (by.y) sheet = nextSheet(sheet, by.y < 0 ? 1 : -1);
      return draw();
    }
    // A window that fills a side floats again from where it was.
    fixHeight();
    zone = null;
    rect = event.shiftKey
      ? resize(rect, 'se', by, area())
      : keepInReach({ ...rect, x: rect.x + by.x, y: rect.y + by.y }, area());
    draw();
  });

  return {
    draw,
    toggleLarge,
    /** Ends a drag that is going on, for a window that closes or is put away. */
    stop() {
      stopBar();
      stopRim();
    },
  };
}
