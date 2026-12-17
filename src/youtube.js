// YouTube's own player, in a frame of its own, driven by the messages its embed answers. No script of YouTube's runs
// in this page: the frame is YouTube's, and the page only talks to it. The frame comes from the privacy-enhanced
// address, and only once a song is asked for: until then nothing reaches YouTube.
import { el } from './dom.js';

/** Where the player comes from: the one address the page lets into a frame, for the window that plays songs. */
export const YOUTUBE = 'https://www.youtube-nocookie.com';

/**
 * What the player says about itself, a little at a time.
 * @typedef {object} News
 * @property {number} [state] -1 not started, 0 ended, 1 playing, 2 paused, 3 loading, 5 ready to play.
 * @property {number} [time] Seconds into the song.
 * @property {number} [duration] The song's length, in seconds.
 * @property {number} [volume] 0 to 100.
 * @property {boolean} [muted]
 */

/** @param {unknown} value */
const number = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/**
 * @param {HTMLElement} stage Where the frame goes.
 * @param {object} listeners
 * @param {(news: News) => void} listeners.news
 * @param {(code: number) => void} listeners.error 2 a wrong id, 5 a song this browser cannot play, 100 gone, 101 and
 *   150 not to be played on other sites.
 */
export function createPlayer(stage, { news, error }) {
  /** @type {HTMLIFrameElement | null} */
  let frame = null;
  let ready = false;
  /** Said before the player was ready to hear it. @type {object[]} */
  let waiting = [];
  let knocking = 0;

  /** @param {object} message */
  const post = (message) =>
    frame?.contentWindow?.postMessage(
      JSON.stringify({ ...message, id: 1, channel: 'widget' }),
      YOUTUBE,
    );
  /** @param {string} func @param {unknown[]} [args] */
  const command = (func, args = []) => {
    const message = { event: 'command', func, args };
    if (ready) post(message);
    else if (frame) waiting.push(message);
  };

  /** @param {MessageEvent} event */
  function heard(event) {
    if (
      event.origin !== YOUTUBE ||
      !frame ||
      event.source !== frame.contentWindow
    )
      return;
    /** @type {unknown} */
    let data;
    try {
      data = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (typeof data !== 'object' || data === null) return;
    const { event: kind, info } =
      /** @type {{ event?: unknown, info?: unknown }} */ (data);
    if (kind === 'onReady') {
      ready = true;
      clearInterval(knocking);
      post({ event: 'command', func: 'addEventListener', args: ['onError'] });
      for (const message of waiting) post(message);
      waiting = [];
    } else if (
      (kind === 'infoDelivery' || kind === 'initialDelivery') &&
      typeof info === 'object' &&
      info !== null
    ) {
      const told = /** @type {Record<string, unknown>} */ (info);
      news({
        state: number(told.playerState),
        time: number(told.currentTime),
        duration: number(told.duration),
        volume: number(told.volume),
        muted: typeof told.muted === 'boolean' ? told.muted : undefined,
      });
    } else if (kind === 'onError') error(Number(info));
  }
  addEventListener('message', heard);

  /** @param {string} video */
  function open(video) {
    const query = new URLSearchParams({
      enablejsapi: '1',
      autoplay: '1',
      playsinline: '1',
      rel: '0',
      origin: location.origin,
    });
    frame = el('iframe', {
      class: 'music-frame',
      src: `${YOUTUBE}/embed/${encodeURIComponent(video)}?${query}`,
      title: 'YouTube video player',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      // YouTube plays nothing for a page that does not say where it is.
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    // It hears only once it has loaded, and may not hear the first knock: this page knocks until it answers.
    frame.addEventListener('load', () => {
      post({ event: 'listening' });
      clearInterval(knocking);
      knocking = window.setInterval(() => post({ event: 'listening' }), 250);
    });
    stage.append(frame);
  }

  return {
    /** Plays a song; the first one makes the frame. @param {string} video */
    play(video) {
      if (frame) command('loadVideoById', [video]);
      else open(video);
    },
    resume: () => command('playVideo'),
    pause: () => command('pauseVideo'),
    /** @param {number} seconds */
    seek: (seconds) => command('seekTo', [seconds, true]),
    /** @param {number} level 0 to 100. */
    volume: (level) => command('setVolume', [level]),
    /** @param {boolean} on */
    mute: (on) => command(on ? 'mute' : 'unMute'),
    /** Whether a song has been asked for, and the frame is there. */
    get open() {
      return frame !== null;
    },
    /** Takes the frame away, and with it the sound. */
    stop() {
      removeEventListener('message', heard);
      clearInterval(knocking);
      frame?.remove();
      frame = null;
      ready = false;
      waiting = [];
    },
  };
}
