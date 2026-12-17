// Music: the songs of content/music.js, dressed as the media players of that time were. The picture is above, the
// list of songs in the middle, and at the foot a bar of dark glass with a round play button between Previous and
// Next. YouTube's own player plays each song, with its picture in sight; nothing reaches YouTube until a song is
// asked for.
import music from '../content/music.js';
import { anchor, musicProblems } from '../src/content.js';
import { el } from '../src/dom.js';
import { createPlayer, YOUTUBE } from '../src/youtube.js';

export const problems = () => musicProblems(music);
export const frames = [YOUTUBE];

const SVG = 'http://www.w3.org/2000/svg';
/**
 * The signs on the buttons, drawn for this project on a grid of 24: filled shapes, and lines where a second value
 * is true.
 * @type {Record<string, [string, boolean?][]>}
 */
const GLYPHS = {
  play: [['M8 5.5v13l10.5-6.5z']],
  pause: [['M7 5h3.5v14H7zM13.5 5H17v14h-3.5z']],
  previous: [['M6 6h2.5v12H6zM19 6v12l-9-6z']],
  next: [['M15.5 6H18v12h-2.5zM5 6v12l9-6z']],
  shuffle: [
    [
      'M3 7h3.5c2 0 3 1 4.2 2.8l2.6 4.4C14.5 16 15.5 17 17.5 17H21M3 17h3.5c2 0 3-1 4.2-2.8M13.3 9.8C14.5 8 15.5 7 17.5 7H21M18 4l3 3-3 3M18 14l3 3-3 3',
      true,
    ],
  ],
  repeat: [
    [
      'M4 12V9.5A2.5 2.5 0 0 1 6.5 7H19M16 4l3 3-3 3M20 12v2.5a2.5 2.5 0 0 1-2.5 2.5H5M8 20l-3-3 3-3',
      true,
    ],
  ],
  speaker: [
    ['M4 9.5h3.5L12 6v12l-4.5-3.5H4z'],
    ['M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10', true],
  ],
  muted: [
    ['M4 9.5h3.5L12 6v12l-4.5-3.5H4z'],
    ['M15.5 9.5l5 5M20.5 9.5l-5 5', true],
  ],
  note: [
    ['M9 18.5V6.5l10-2.5v11'],
    [
      'M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    ],
  ],
};

/** @param {keyof typeof GLYPHS} name */
function glyph(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('class', 'glyph');
  for (const [d, line] of GLYPHS[name]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    if (line) {
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
    } else path.setAttribute('fill', 'currentColor');
    svg.append(path);
  }
  return svg;
}

/** Minutes and seconds, as a player shows them. @param {number} seconds */
const clockOf = (seconds) => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** Every song once, in a new order that starts with the one given. @param {number} count @param {number} first */
function shuffled(count, first) {
  const rest = [...Array(count).keys()].filter((n) => n !== first);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [first, ...rest];
}

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host) {
  const { tracks } = music;
  host.classList.add('music');

  const coverTitle = el('p', { class: 'music-cover-title' });
  const coverMore = el('p', { class: 'music-cover-more' });
  const cover = el(
    'div',
    { class: 'music-cover' },
    el('span', { class: 'music-disc' }, glyph('note')),
    coverTitle,
    coverMore,
    el(
      'p',
      { class: 'music-cover-note' },
      'The songs play from YouTube, which hears of your visit once you press Play.',
    ),
  );
  const stage = el('div', { class: 'music-stage' }, cover);

  const nowTitle = el('span', { class: 'music-now-title' });
  const watch = el('span', { class: 'music-watch' });
  const clock = el('span', { class: 'music-clock' }, '0:00');
  const seek = el('input', {
    class: 'music-seek',
    type: 'range',
    min: '0',
    max: '0',
    step: '1',
    value: '0',
    'aria-label': 'Position in the song',
    disabled: '',
  });

  const list = el('ol', {
    class: 'music-list',
    role: 'listbox',
    'aria-label': music.mix,
  });
  const rows = tracks.map((track, n) =>
    el(
      'li',
      {
        class: 'music-row',
        role: 'option',
        'aria-selected': 'false',
        tabindex: n === 0 ? '0' : '-1',
      },
      el('span', { class: 'music-number' }, String(n + 1)),
      el(
        'span',
        { class: 'music-song' },
        el('span', { class: 'music-title' }, track.title),
        el('span', { class: 'music-artist' }, track.artist),
      ),
      el('span', { class: 'music-length' }, '–:––'),
    ),
  );
  list.append(...rows);

  /** @param {keyof typeof GLYPHS} name @param {string} label @param {Record<string, string>} [more] */
  const button = (name, label, more = {}) =>
    el(
      'button',
      {
        class: `music-button music-${name}`,
        type: 'button',
        'aria-label': label,
        ...more,
      },
      glyph(name),
    );
  const shuffle = button('shuffle', 'Shuffle', { 'aria-pressed': 'false' });
  const repeat = button('repeat', 'Repeat', { 'aria-pressed': 'false' });
  const previous = button('previous', 'Previous');
  const play = button('play', 'Play');
  const next = button('next', 'Next');
  const mute = button('speaker', 'Mute', { 'aria-pressed': 'false' });
  const volume = el('input', {
    class: 'music-volume',
    type: 'range',
    min: '0',
    max: '100',
    step: '5',
    value: '80',
    'aria-label': 'Volume',
  });
  const said = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });

  host.append(
    stage,
    el('div', { class: 'music-now' }, nowTitle, watch, clock),
    seek,
    el(
      'p',
      { class: 'music-head' },
      el('span', {}, music.mix),
      el('span', { class: 'music-count' }, `${tracks.length} songs`),
    ),
    list,
    el(
      'div',
      { class: 'music-bar' },
      el('div', { class: 'music-modes' }, shuffle, repeat),
      el('div', { class: 'music-transport' }, previous, play, next),
      el('div', { class: 'music-sound' }, mute, volume),
    ),
    said,
  );

  /** The song in hand, and the one picked in the list. */
  let current = 0;
  let picked = 0;
  let order = tracks.map((_, n) => n);
  let state = -1;
  let time = 0;
  let duration = 0;
  let seeking = false;
  /** Songs that YouTube would not play here. */
  const failed = new Set();

  /** @param {HTMLElement} node @param {string} name */
  const pressed = (node, name) => node.getAttribute(name) === 'true';
  const playing = () => state === 1 || state === 3;

  /** Shows a song's name, as the stage and the line under it do. @param {number} n */
  function show(n) {
    const { title, artist, album, year, video } = tracks[n];
    nowTitle.textContent = `${title} · ${artist}`;
    coverTitle.textContent = title;
    coverMore.textContent = [artist, album, year].filter(Boolean).join(' · ');
    watch.replaceChildren(
      anchor(`https://www.youtube.com/watch?v=${video}`, 'YouTube'),
    );
  }

  /** @param {number} n */
  function pick(n) {
    picked = n;
    rows.forEach((row, at) => {
      row.setAttribute('aria-selected', String(at === n));
      row.tabIndex = at === n ? 0 : -1;
    });
    if (!player.open) {
      current = n;
      show(n);
    }
  }

  function paint() {
    const busy = playing();
    play.setAttribute('aria-label', busy ? 'Pause' : 'Play');
    play.replaceChildren(glyph(busy ? 'pause' : 'play'));
    seek.max = String(Math.floor(duration));
    if (!seeking) seek.value = String(Math.floor(time));
    seek.disabled = !player.open || !duration;
    seek.style.setProperty(
      '--at',
      `${duration ? Math.min(100, (Number(seek.value) / duration) * 100) : 0}%`,
    );
    clock.textContent = duration
      ? `${clockOf(time)} / ${clockOf(duration)}`
      : clockOf(time);
    rows.forEach((row, at) => {
      row.toggleAttribute('data-current', player.open && at === current);
      row.toggleAttribute('data-playing', busy && at === current);
    });
  }

  /** The song a step away in the order of play, passing over those that cannot play; null if none can. @param {number} by */
  function stepFrom(by) {
    const at = order.indexOf(current);
    for (let k = 1; k <= order.length; k += 1) {
      const n =
        order[(((at + by * k) % order.length) + order.length) % order.length];
      if (!failed.has(n)) return n;
    }
    return null;
  }

  /** @param {number} n */
  function start(n) {
    current = n;
    pick(n);
    show(n);
    time = 0;
    duration = 0;
    state = 3;
    const first = !player.open;
    player.play(tracks[n].video);
    if (first) {
      host.toggleAttribute('data-on', true);
      player.volume(Number(volume.value));
      if (pressed(mute, 'aria-pressed')) player.mute(true);
    }
    said.textContent = `Playing ${tracks[n].title}, by ${tracks[n].artist}.`;
    paint();
  }

  const player = createPlayer(stage, {
    news({ state: now, time: at, duration: length, muted }) {
      if (length !== undefined && length > 0) {
        duration = length;
        const cell = rows[current].querySelector('.music-length');
        if (cell) cell.textContent = clockOf(length);
      }
      if (at !== undefined && !seeking) time = at;
      if (muted !== undefined && muted !== pressed(mute, 'aria-pressed')) {
        mute.setAttribute('aria-pressed', String(muted));
        mute.replaceChildren(glyph(muted ? 'muted' : 'speaker'));
      }
      if (now !== undefined && now !== state) {
        state = now;
        // At the end of a song the next one plays; at the end of the list only when it repeats.
        if (now === 0) {
          const following = stepFrom(1);
          const round =
            following !== null &&
            order.indexOf(following) <= order.indexOf(current);
          if (following !== null && (!round || pressed(repeat, 'aria-pressed')))
            start(following);
        }
      }
      paint();
    },
    error() {
      failed.add(current);
      rows[current].toggleAttribute('data-failed', true);
      const cell = rows[current].querySelector('.music-length');
      if (cell) cell.textContent = 'Not here';
      said.textContent = `${tracks[current].title} cannot be played here.`;
      const following = stepFrom(1);
      if (following !== null) start(following);
      else {
        state = -1;
        paint();
      }
    },
  });

  play.addEventListener('click', () => {
    if (!player.open) start(picked);
    else if (playing()) player.pause();
    else player.resume();
  });
  previous.addEventListener('click', () => {
    // A song well under way starts again; near its start, the one before plays.
    if (player.open && time > 3) {
      player.seek(0);
      time = 0;
      paint();
      return;
    }
    const before = stepFrom(-1);
    if (before !== null) start(before);
  });
  next.addEventListener('click', () => {
    const following = stepFrom(1);
    if (following !== null) start(following);
  });
  shuffle.addEventListener('click', () => {
    const on = !pressed(shuffle, 'aria-pressed');
    shuffle.setAttribute('aria-pressed', String(on));
    order = on ? shuffled(tracks.length, current) : tracks.map((_, n) => n);
  });
  repeat.addEventListener('click', () =>
    repeat.setAttribute(
      'aria-pressed',
      String(!pressed(repeat, 'aria-pressed')),
    ),
  );
  mute.addEventListener('click', () => {
    const on = !pressed(mute, 'aria-pressed');
    mute.setAttribute('aria-pressed', String(on));
    mute.replaceChildren(glyph(on ? 'muted' : 'speaker'));
    player.mute(on);
  });
  const level = () =>
    volume.style.setProperty('--at', `${Number(volume.value)}%`);
  level();
  volume.addEventListener('input', () => {
    level();
    player.volume(Number(volume.value));
  });
  seek.addEventListener('input', () => {
    seeking = true;
    time = Number(seek.value);
    paint();
  });
  seek.addEventListener('change', () => {
    seeking = false;
    player.seek(Number(seek.value));
  });

  // The list, as lists were: a click picks a song and a double click plays it; Enter plays the one picked, and the
  // arrow keys walk the list. A tap plays at once.
  let touch = false;
  list.addEventListener('pointerdown', (event) => {
    touch = event.pointerType === 'touch';
  });
  rows.forEach((row, n) => {
    row.addEventListener('click', () => {
      if (touch) start(n);
      else pick(n);
      row.focus({ preventScroll: true });
    });
    row.addEventListener('dblclick', () => start(n));
  });
  list.addEventListener('keydown', (event) => {
    const moves = {
      ArrowDown: picked + 1,
      ArrowUp: picked - 1,
      Home: 0,
      End: rows.length - 1,
    };
    if (Object.hasOwn(moves, event.key)) {
      event.preventDefault();
      const to = Math.max(
        0,
        Math.min(
          rows.length - 1,
          moves[/** @type {keyof typeof moves} */ (event.key)],
        ),
      );
      pick(to);
      rows[to].focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      start(picked);
    }
  });

  pick(0);
  paint();
  // The play button takes the focus while this window still has it: Space then plays.
  if (host.closest('.window')?.contains(document.activeElement))
    play.focus({ preventScroll: true });

  return () => player.stop();
}
