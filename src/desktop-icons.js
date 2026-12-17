// The icons on the desktop, which behave as on a desktop of that time. A click selects one, a double click or
// Enter opens it. Ctrl or ⌘ with a click adds one to the selection or takes it away, and Shift with a click
// selects every icon from the last one chosen to this one. A drag that starts on the empty desktop draws a box and
// selects every icon the box touches; Shift, Ctrl or ⌘ keeps what was selected before, and Escape in the middle
// puts it back. The arrow keys walk from icon to icon, with Shift they stretch the selection, Ctrl or ⌘ and A
// selects them all, and Escape lets go of them. A finger opens an icon with one tap.
import { el } from './dom.js';
import { boxBetween, nextTo, touched } from './selection.js';
import { tile } from './tile.js';

/** Below this a press on the empty desktop is still a click. */
const START = 4;
/** @type {Record<string, 'left' | 'right' | 'up' | 'down'>} */
const ARROWS = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

/** @param {Element} node */
const boxOf = (node) => {
  const { left, top, right, bottom } = node.getBoundingClientRect();
  return { left, top, right, bottom };
};

/**
 * @param {import('./types.js').WindowEntry[]} entries
 * @param {(id: string) => void} open
 */
export function createDesktopIcons(entries, open) {
  const items = entries.map((entry) =>
    el(
      'li',
      {
        class: 'icon',
        role: 'option',
        tabindex: '-1',
        'aria-selected': 'false',
        'data-opens': entry.id,
      },
      tile(entry.icon),
      el('span', { class: 'icon-label' }, entry.title),
    ),
  );
  const list = el(
    'ul',
    {
      class: 'icons',
      role: 'listbox',
      'aria-label': 'Desktop',
      'aria-multiselectable': 'true',
      'aria-describedby': 'icons-hint',
    },
    ...items,
  );
  const hint = el(
    'p',
    { id: 'icons-hint', class: 'visually-hidden' },
    'Double-click, press Enter or tap to open.',
  );
  const node = el('nav', { 'aria-label': 'Desktop' }, list, hint);
  items[0]?.setAttribute('tabindex', '0');

  /** @type {Set<HTMLElement>} */
  let selected = new Set();
  /** Where a stretch with Shift starts: the icon chosen last without it. @type {HTMLElement} */
  let anchor = items[0];
  /** @param {Iterable<HTMLElement>} chosen */
  const select = (chosen) => {
    selected = new Set(chosen);
    for (const item of items)
      item.setAttribute('aria-selected', String(selected.has(item)));
  };
  /** Every icon from the anchor to this one, in their order. @param {HTMLElement} item */
  const stretch = (item) => {
    const [from, to] = [
      items.indexOf(/** @type {HTMLLIElement} */ (anchor)),
      items.indexOf(/** @type {HTMLLIElement} */ (item)),
    ].sort((a, b) => a - b);
    return items.slice(from, to + 1);
  };
  /** The one icon that Tab comes to. @param {HTMLElement} item */
  const settle = (item) => {
    for (const other of items)
      other.setAttribute('tabindex', other === item ? '0' : '-1');
  };
  /**
   * The focus moved by a key. Browsers show no focus ring after a key pressed with Ctrl or ⌘, so the icon is
   * marked here for as long as it keeps that focus.
   * @param {HTMLElement} item
   */
  const focus = (item) => {
    settle(item);
    item.toggleAttribute('data-keyed', true);
    item.focus({ preventScroll: false });
  };
  /** @param {HTMLElement} item */
  const openOne = (item) => open(/** @type {string} */ (item.dataset.opens));

  list.addEventListener('focusin', ({ target }) => {
    if (target instanceof HTMLLIElement && items.includes(target))
      settle(target);
  });
  list.addEventListener('focusout', ({ target }) => {
    if (target instanceof HTMLElement) target.removeAttribute('data-keyed');
  });

  /** What kind of pointer pressed last: a finger opens at once. */
  let pointer = '';
  for (const item of items) {
    item.addEventListener('pointerdown', (event) => {
      pointer = event.pointerType;
      if (event.button !== 0 || pointer === 'touch') return;
      const many = event.ctrlKey || event.metaKey;
      if (event.shiftKey) {
        select(many ? [...selected, ...stretch(item)] : stretch(item));
        return;
      }
      anchor = item;
      if (many) {
        const next = new Set(selected);
        if (next.has(item)) next.delete(item);
        else next.add(item);
        select(next);
      } else if (!selected.has(item)) select([item]);
    });
    item.addEventListener('click', (event) => {
      // A click from the keyboard or a screen reader has no count: it means open.
      if (event.detail === 0 || pointer === 'touch') return openOne(item);
      // A plain click on one of several that are selected leaves that one alone.
      if (
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        event.detail === 1
      )
        select([item]);
    });
    item.addEventListener('dblclick', () => openOne(item));
  }

  list.addEventListener('keydown', (event) => {
    const item = /** @type {HTMLLIElement} */ (event.target);
    const at = items.indexOf(item);
    if (at < 0 || event.isComposing) return;
    const many = event.ctrlKey || event.metaKey;
    const way = ARROWS[event.key];
    if (way || event.key === 'Home' || event.key === 'End') {
      const to =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? items.length - 1
            : nextTo(items.map(boxOf), at, way);
      event.preventDefault();
      if (to < 0) return;
      focus(items[to]);
      // With Shift the selection stretches from the anchor; with Ctrl or ⌘ only the focus moves, as in a list of
      // files; without either, the icon reached is the one selected.
      if (event.shiftKey) select(stretch(items[to]));
      else if (!many) {
        anchor = items[to];
        select([items[to]]);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      for (const one of selected.has(item) ? [...selected] : [item])
        openOne(one);
    } else if (event.key === ' ') {
      event.preventDefault();
      anchor = item;
      if (!many) select([item]);
      else if (selected.has(item))
        select([...selected].filter((one) => one !== item));
      else select([...selected, item]);
    } else if (many && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      select(items);
    } else if (event.key === 'Escape' && selected.size) {
      // Taken here, so that it does not also close the window in front.
      event.preventDefault();
      select([]);
    }
  });

  // While a press that began on the desktop lasts, nothing it passes over is selected as text: Safari would
  // select the text of a window that a drag from an icon, or a box, crosses.
  list.addEventListener('pointerdown', (press) => {
    for (const item of items) item.removeAttribute('data-keyed');
    if (press.pointerType === 'touch' || press.button !== 0) return;
    const stop = new AbortController();
    addEventListener('selectstart', (event) => event.preventDefault(), {
      signal: stop.signal,
      capture: true,
    });
    for (const type of ['pointerup', 'pointercancel'])
      addEventListener(type, () => stop.abort(), {
        signal: stop.signal,
        capture: true,
      });
  });

  // A drag from the empty desktop draws the box.
  list.addEventListener('pointerdown', (press) => {
    if (
      press.button !== 0 ||
      !press.isPrimary ||
      press.pointerType === 'touch' ||
      !(press.target instanceof Element) ||
      press.target.closest('.icon')
    )
      return;
    const before = selected;
    const keep = press.shiftKey || press.ctrlKey || press.metaKey;
    const from = { x: press.clientX, y: press.clientY };
    const boxes = items.map(boxOf);
    const area = el('div', { class: 'marquee', 'aria-hidden': 'true' });
    let drawn = false;
    const stop = new AbortController();
    const { signal } = stop;
    /** @param {boolean} done */
    const finish = (done) => {
      if (signal.aborted) return;
      stop.abort();
      area.remove();
      if (!done) select(before);
      // A click on the empty desktop lets go of every icon.
      else if (!drawn && !keep) select([]);
      // After a box, the keyboard goes on from the icons it chose, so that Escape lets go of them.
      const first = items.find((item) => selected.has(item));
      if (done && drawn && first) {
        anchor = first;
        settle(first);
        first.focus({ preventScroll: true });
      }
    };
    list.setPointerCapture(press.pointerId);
    list.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerId !== press.pointerId) return;
        if (event.buttons === 0) return finish(true);
        const to = { x: event.clientX, y: event.clientY };
        if (!drawn) {
          if (Math.hypot(to.x - from.x, to.y - from.y) < START) return;
          drawn = true;
          getSelection()?.removeAllRanges();
          node.append(area);
        }
        const box = boxBetween(from, to);
        area.style.setProperty('left', `${box.left}px`);
        area.style.setProperty('top', `${box.top}px`);
        area.style.setProperty('width', `${box.right - box.left}px`);
        area.style.setProperty('height', `${box.bottom - box.top}px`);
        const hit = touched(box, boxes).map((i) => items[i]);
        select(keep ? [...before, ...hit] : hit);
      },
      { signal },
    );
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      list.addEventListener(
        type,
        (event) => {
          if (/** @type {PointerEvent} */ (event).pointerId === press.pointerId)
            finish(type === 'pointerup');
        },
        { signal },
      );
    addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        // While the button is held on the desktop, Escape only takes back the box: never a window.
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      },
      { signal, capture: true },
    );
  });

  return {
    node,
    /** @param {string} id */
    icon: (id) => items.find((item) => item.dataset.opens === id),
  };
}
