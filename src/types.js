// Types only: this file holds no code, and the page never loads it.

/**
 * @typedef {object} WindowEntry
 * @property {string} id Lowercase words joined by hyphens; also the file name in windows/.
 * @property {string} title
 * @property {string} icon A name in src/icons.js.
 */

/**
 * @typedef {object} Config
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {string} lang
 * @property {boolean} listed
 * @property {string} tint
 * @property {string} logo
 * @property {string} wallpaper
 * @property {string | null} sound Played as the startup screen begins; null for none.
 * @property {WindowEntry[]} windows
 */

/**
 * What a window's module gets besides the element it draws in.
 * @typedef {object} WindowContext
 * @property {Config} config
 * @property {(id: string) => void} open Opens another window, or brings it to the front.
 */

/**
 * A file in windows/ exports `render`, which may be async. It may return a function that runs when the window
 * closes.
 * @typedef {object} WindowModule
 * @property {(host: HTMLElement, context: WindowContext) => void | (() => void) | Promise<void | (() => void)>} render
 */

export {};
