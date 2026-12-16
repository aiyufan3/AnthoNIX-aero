// The time at the end of the taskbar, and what a click on it opens, as on a desktop of that time: the date in full,
// a month of the calendar and a clock face with the time under it. Escape, a click elsewhere or the time again
// closes it; while it is closed, nothing ticks but the minute.
import { el } from './dom.js';

/** Twelve marks around the face, the longer four at the quarters. */
const MARKS = Array.from({ length: 12 }, (_, hour) => {
  const turn = (hour / 12) * 2 * Math.PI;
  const [inner, width] = hour % 3 === 0 ? [36, 2.6] : [39, 1.6];
  const at = (/** @type {number} */ r) =>
    `${(50 + r * Math.sin(turn)).toFixed(2)} ${(50 - r * Math.cos(turn)).toFixed(2)}`;
  return `<path d="M${at(inner)}L${at(43)}" stroke="#2d4f6d" stroke-width="${width}" stroke-linecap="round"/>`;
}).join('');

/** The face, drawn for this project. Each hand points at twelve and turns about the middle. */
const FACE =
  '<svg viewBox="0 0 100 100"><defs><radialGradient id="dial-glass" cx="50%" cy="32%" r="70%">' +
  '<stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="#eaf5fc"/><stop offset="1" stop-color="#b7d6ec"/>' +
  '</radialGradient></defs>' +
  '<circle cx="50" cy="50" r="47" fill="url(#dial-glass)" stroke="#557c9c" stroke-width="1.6"/>' +
  '<circle cx="50" cy="50" r="44.5" fill="none" stroke="#fff" stroke-opacity=".8"/>' +
  MARKS +
  '<path class="hand hour" d="M50 56V27" stroke="#1d3a55" stroke-width="4" stroke-linecap="round"/>' +
  '<path class="hand minute" d="M50 57V14" stroke="#1d3a55" stroke-width="2.6" stroke-linecap="round"/>' +
  '<path class="hand second" d="M50 61V11" stroke="#d1462c" stroke-width="1.2" stroke-linecap="round"/>' +
  '<circle cx="50" cy="50" r="3" fill="#1d3a55"/><circle cx="50" cy="50" r="1.3" fill="#d1462c"/></svg>';

/**
 * Where each hand points, in degrees from twelve, at a moment.
 * @param {Date} now
 */
export function handsAt(now) {
  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  return {
    hour: ((now.getHours() % 12) + minutes / 60) * 30,
    minute: minutes * 6,
    second: seconds * 6,
  };
}

/**
 * The days a month's page shows: six rows of seven, from the first day of the week that holds the 1st, as such
 * calendars always showed, so that the page keeps its height from month to month. Days of the months before and
 * after fill the rows.
 * @param {number} year
 * @param {number} month 0 for January.
 * @param {number} firstDay 0 for Sunday, 1 for Monday.
 * @returns {Date[][]}
 */
export function monthPage(year, month, firstDay) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() - firstDay + 7) % 7;
  return Array.from({ length: 6 }, (_, row) =>
    Array.from(
      { length: 7 },
      (_, column) => new Date(year, month, 1 - lead + row * 7 + column),
    ),
  );
}

/**
 * The first day of the week where the language is spoken, counted as Date counts days: 0 for Sunday, 1 for
 * Monday, 6 for Saturday. Sunday where the browser cannot say.
 * @param {string} lang
 */
export function weekStart(lang) {
  try {
    const locale =
      /** @type {Intl.Locale & { getWeekInfo?: () => { firstDay: number }, weekInfo?: { firstDay: number } }} */ (
        new Intl.Locale(lang)
      );
    const first = (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay;
    return typeof first === 'number' ? first % 7 : 0;
  } catch {
    return 0;
  }
}

/** @param {Date} a @param {Date} b */
const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** @param {import('./types.js').Config} config */
export function createClock(config) {
  const { lang } = config;
  const time = el('time', {});
  const button = el(
    'button',
    {
      class: 'clock',
      type: 'button',
      'aria-expanded': 'false',
      'aria-controls': 'clock-flyout',
      'aria-haspopup': 'dialog',
    },
    time,
  );
  const heading = el('h2', { class: 'flyout-date', id: 'clock-date' });
  const title = el('p', {
    class: 'calendar-month',
    id: 'calendar-month',
    'aria-live': 'polite',
  });
  const back = el(
    'button',
    { class: 'calendar-step', type: 'button', 'aria-label': 'Previous month' },
    '‹',
  );
  const on = el(
    'button',
    { class: 'calendar-step', type: 'button', 'aria-label': 'Next month' },
    '›',
  );
  const grid = el('table', {
    class: 'calendar-grid',
    'aria-labelledby': 'calendar-month',
  });
  const face = el('span', { class: 'dial', 'aria-hidden': 'true' });
  // The only markup that is not built element by element: the project's own drawing.
  face.innerHTML = FACE;
  const digital = el('p', { class: 'dial-time' });
  const flyout = el(
    'section',
    {
      class: 'clock-flyout',
      id: 'clock-flyout',
      role: 'dialog',
      'aria-labelledby': 'clock-date',
      tabindex: '-1',
    },
    heading,
    el(
      'div',
      { class: 'flyout-body' },
      el(
        'div',
        { class: 'calendar' },
        el('div', { class: 'calendar-head' }, back, title, on),
        grid,
      ),
      el('div', { class: 'dial-side' }, face, digital),
    ),
  );
  flyout.hidden = true;
  const hands = /** @type {Record<string, SVGElement>} */ (
    Object.fromEntries(
      ['hour', 'minute', 'second'].map((name) => [
        name,
        face.querySelector(`.${name}`),
      ]),
    )
  );

  const firstDay = weekStart(lang);
  let shown = { year: 0, month: 0 };
  /** @param {number} year @param {number} month */
  function drawMonth(year, month) {
    const page = new Date(year, month, 1);
    shown = { year: page.getFullYear(), month: page.getMonth() };
    title.textContent = page.toLocaleDateString(lang, {
      month: 'long',
      year: 'numeric',
    });
    const today = new Date();
    const rows = monthPage(shown.year, shown.month, firstDay);
    grid.replaceChildren(
      el(
        'thead',
        {},
        el(
          'tr',
          {},
          ...rows[0].map((day) =>
            el(
              'th',
              {
                scope: 'col',
                abbr: day.toLocaleDateString(lang, { weekday: 'long' }),
              },
              day.toLocaleDateString(lang, { weekday: 'short' }),
            ),
          ),
        ),
      ),
      el(
        'tbody',
        {},
        ...rows.map((week) =>
          el(
            'tr',
            {},
            ...week.map((day) => {
              const cell = el('td', {}, String(day.getDate()));
              if (day.getMonth() !== shown.month) cell.className = 'other';
              if (sameDay(day, today))
                cell.setAttribute('aria-current', 'date');
              return cell;
            }),
          ),
        ),
      ),
    );
  }
  back.addEventListener('click', () => drawMonth(shown.year, shown.month - 1));
  on.addEventListener('click', () => drawMonth(shown.year, shown.month + 1));

  let ticking = 0;
  let today = new Date();
  /** The time on the button, every minute; with the face open, everything, every second. */
  function tick() {
    clearTimeout(ticking);
    const now = new Date();
    // Past midnight, today is another day: the page shows its month, or marks it where it is.
    if (!flyout.hidden && !sameDay(now, today)) {
      const onToday =
        shown.year === today.getFullYear() && shown.month === today.getMonth();
      drawMonth(
        onToday ? now.getFullYear() : shown.year,
        onToday ? now.getMonth() : shown.month,
      );
    }
    today = now;
    time.textContent = now.toLocaleTimeString(lang, {
      hour: 'numeric',
      minute: '2-digit',
    });
    time.dateTime = now.toTimeString().slice(0, 5);
    button.title = now.toLocaleDateString(lang, { dateStyle: 'full' });
    if (!flyout.hidden) {
      heading.textContent = button.title;
      digital.textContent = now.toLocaleTimeString(lang);
      for (const [name, degrees] of Object.entries(handsAt(now)))
        hands[name]?.style.setProperty('transform', `rotate(${degrees}deg)`);
    }
    const step = flyout.hidden ? 60_000 : 1_000;
    ticking = window.setTimeout(tick, step - (now.getTime() % step));
  }

  /** @param {boolean} open @param {boolean} [returnFocus] */
  function toggle(open, returnFocus = false) {
    if (open === !flyout.hidden) return;
    flyout.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      const today = new Date();
      drawMonth(today.getFullYear(), today.getMonth());
      tick();
      flyout.focus({ preventScroll: true });
    } else {
      tick();
      if (returnFocus) button.focus({ preventScroll: true });
    }
  }
  button.addEventListener('click', () => toggle(Boolean(flyout.hidden)));
  flyout.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      // Taken here, so that it does not also close the window in front.
      event.preventDefault();
      toggle(false, true);
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      drawMonth(shown.year, shown.month + (event.key === 'PageUp' ? -1 : 1));
    }
  });
  addEventListener('pointerdown', ({ target }) => {
    if (
      !flyout.hidden &&
      target instanceof Node &&
      !flyout.contains(target) &&
      !button.contains(target)
    )
      toggle(false);
  });
  flyout.addEventListener('focusout', ({ relatedTarget }) => {
    if (
      relatedTarget instanceof Node &&
      !flyout.contains(relatedTarget) &&
      relatedTarget !== button
    )
      toggle(false);
  });
  tick();

  return { button, flyout };
}
