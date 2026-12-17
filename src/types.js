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
 * @property {string | null} repository Where the source is, for people and programs that want to build on it.
 * @property {WindowEntry[]} windows
 * @property {string | null} [proxy] Where AskAnthony sends a question for a language model to answer: the address of
 *   a proxy that keeps the key, as docs/proxy.md describes. Null, or left out, for none.
 */

/**
 * @typedef {object} Link
 * @property {string} label
 * @property {string} href An address that starts with https://, http:// or mailto:.
 */

/**
 * The person this desktop belongs to: content/person.js.
 * @typedef {object} Person
 * @property {boolean} fictional True for a made-up person; the windows then say so.
 * @property {string} name
 * @property {string} role
 * @property {string} [place] Where they are, if they want to say.
 * @property {string[]} about Paragraphs.
 * @property {Link[]} links
 */

/**
 * One entry of content/projects.js.
 * @typedef {object} Project
 * @property {string} title
 * @property {number} year
 * @property {string} summary
 * @property {string[]} tags
 * @property {string} [href]
 */

/**
 * One entry of content/notes.js.
 * @typedef {object} Note
 * @property {string} date As "2026-12-16".
 * @property {string} title
 * @property {string[]} text Paragraphs.
 */

/**
 * One song of content/music.js: a video on YouTube.
 * @typedef {object} Track
 * @property {string} video The video's id, the eleven letters, digits, "-" and "_" at the end of its address.
 * @property {string} title
 * @property {string} artist
 * @property {string} [album]
 * @property {number} [year]
 */

/**
 * The songs of the Music window: content/music.js.
 * @typedef {object} Music
 * @property {string} mix The name of the list.
 * @property {Track[]} tracks In the order they play.
 */

/**
 * What a window's module gets besides the element it draws in.
 * @typedef {object} WindowContext
 * @property {Config} config
 * @property {(id: string) => void} open Opens another window, or brings it to the front.
 * @property {() => void} close Closes this window.
 */

/**
 * A file in windows/ exports `render`, which may be async. It may return a function that runs when the window
 * closes. It may also export `problems`, which checks the content it shows.
 * @typedef {object} WindowModule
 * @property {(host: HTMLElement, context: WindowContext) => void | (() => void) | Promise<void | (() => void)>} render
 * @property {() => string[]} [problems] What is wrong with the content the window shows; the build runs it and stops
 *   when there is anything.
 * @property {string[]} [frames] The addresses, each "https://" and a host, whose pages the window shows in a frame:
 *   the page's security policy lets those in, and no others.
 */

export {};
