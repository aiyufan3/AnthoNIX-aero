# AGENTS.md

For AI coding agents, and for people, who work on this repository or build their
own desktop from it. The README says what it is; this says how to work on it.

## In one paragraph

A desktop in a web page, written in plain browser JavaScript modules and CSS:
no runtime dependencies, no bundler, no framework. `node scripts/build.js` turns
the repository into a static site in `dist/`, which GitHub Pages serves. Node is
needed to build; the development tools (types, lint, tests) come from
`npm install`.

## Commands

| To                      | Run                                                                             |
| ----------------------- | ------------------------------------------------------------------------------- |
| Build and serve locally | `npm start`, then open the address it prints                                    |
| Build only              | `npm run build`                                                                 |
| Check everything        | `npm run check`: types, lint, format, unit tests, build, size budget, leak scan |
| Format every file       | `npm run format`                                                                |
| Look for leaks only     | `npm run scan`                                                                  |
| Browser tests           | `npx playwright install chromium webkit` once, then `npm run e2e`               |
| Icons after a new logo  | `npm run icons`                                                                 |
| Check a proxy           | `npm run proxy-check -- <its address> --origin <the site's origin>`             |

Run `npm run check` before every commit; CI runs it and the browser tests on
every pull request.

## Where things are

| Path              | What it holds                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `aero.config.js`  | Name, texts, tint, logo, wallpaper, startup sound, source address and the list of windows |
| `content/`        | The person, projects, notes and songs the windows show, as plain data                     |
| `windows/<id>.js` | One module for each window: `export function render(host, context)`                       |
| `src/`            | The desktop: windows, taskbar, Start menu, clock, startup screen                          |
| `src/answers.js`  | The assistant's own answers, from `content/` and the configuration; no page needed        |
| `src/proxy.js`    | The page's side of a proxy: what it sends, and the replies it accepts                     |
| `docs/proxy.md`   | The brief for building a proxy, so that a language model can answer too                   |
| `src/types.js`    | The shapes of the configuration, the content and a window module                          |
| `brand/`          | Logo, its icons and the wallpaper, under their own terms                                  |
| `scripts/steps/`  | The build, as numbered steps run in order                                                 |
| `tests/unit/`     | `node:test` tests                                                                         |
| `tests/e2e/`      | Playwright tests, in Chromium and WebKit, at desktop and phone sizes                      |
| `tests/site/`     | A test site of its own, so that changing the configuration cannot break the tests         |

## Making it someone's own

1. In `aero.config.js`, change the name, the texts and the tint, and set
   `repository` to the new source address, or `null`. At the top of
   `README.md`, point the CI badge and the link to the live desktop at the new
   repository and site, and replace or remove the picture, which shows this
   project's name and logo.
2. In `content/`, replace the made-up person in `person.js` and set
   `fictional` to `false`; replace the entries of `projects.js` and
   `notes.js`, and the songs of `music.js`, each a title, an artist and a
   YouTube video id. A new project, note or song is one more entry in its
   file.
3. For a new logo, change `logo` and run `npm run icons`.
4. Run `npm run check`. A wrong field stops the build with a line such as
   `content/notes.js: entry 1, date: must be a date such as "2026-12-16"`.

## Adding a window

1. Add `{ id, title, icon }` to `windows` in `aero.config.js`. `icon` is one of
   the names in `src/icons.js`.
2. Add `windows/<id>.js`, which exports `render(host, { config, open, close })`.
   It may return a function that runs when the window closes, and may export
   `problems()`, which the build runs to check the content the window shows.
3. Put the window's own styles, if it has any, in `windows/<id>.css`: the build
   copies the file and links it in the page. A stylesheet anywhere else is not
   published.
4. Build the window's elements with `el()` from `src/dom.js`. Text always goes
   in as text.

## The assistant

AskAnthony, the window `ask`, answers questions from what the desktop holds.
`src/answers.js` does the answering and needs no page:
`answerer({ config, person, projects, notes }).answer(question)` returns the
text as blocks (a sentence, a quote, a list), the links that answer it, the
windows that say more, and whether anything answered at all. The Shell's `ask`
command and `window.aero.ask` use the same function.

- It invents nothing. Every fact in an answer is the content's own words: quoted,
  listed, or set in a fixed sentence, as a project's summary is.
- When it is not sure, it says it cannot find the answer rather than guess. A
  word that nothing on the desktop holds, such as a name it does not know or
  "salary", makes a question one it cannot answer; so does a question whose
  content words no single answer holds. An answer about someone or something
  else is the mistake it is built to avoid.
- A person who is made up is called so, in the greeting and in the answers about
  who they are and whether they are real.
- It never calls the person he or she; it uses their full name.
- It finds the kind of question by a few English words for each kind, in
  `KINDS`, and the content it is about by the words they share, rarer words
  counting more and a whole title most. Asked about projects or notes, it looks
  among those alone. "This", "here" and "it", with nothing on the desktop named,
  point at the desktop itself. A word one key slip away from a word it knows is
  read as that word.
- To answer in another language, change those words and the replies.
- A new kind of question is an entry in `KINDS` and a reply in `KNOWN`, with a
  test in `tests/unit/answers.test.js` that fails without it.
- The window's title in `aero.config.js` is the assistant's name.

### With a language model

`proxy` in `aero.config.js` is the address of a proxy that the owner deploys,
which keeps the model's key; `null`, or left out, for none. With one, the window
sends each question there first, with the conversation so far, and shows the
reply as text (`src/proxy.js`); when there is no answer as agreed within 12
seconds, it answers on its own, as above. The Shell's `ask` and
`window.aero.ask` always answer on their own. The repository holds no proxy:
[docs/proxy.md](docs/proxy.md) is the brief for building one, with what it
receives, what it answers, what it must keep to, the rules for the model, and
`npm run proxy-check` to say whether it keeps to all of that. To build one, work
through its last section, and never write a key into a file, a commit or a chat.

## What the code keeps to

- No runtime dependencies. Browser modules only, loaded as they are.
- The page's Content Security Policy allows its own files and nothing else: no
  inline scripts, no inline styles, no `style` attributes in markup. Set styles
  with classes, or with `node.style` from code. Two things may come from
  elsewhere. One is a frame: a window module may export `frames`, the
  addresses whose pages it shows in a frame, each `https://` and a host, and
  the build lets those in for the windows in the configuration. Music names
  YouTube's privacy-enhanced player, `https://www.youtube-nocookie.com`, and
  makes its frame only when a song is asked for; it talks to it with messages,
  and no script of YouTube's runs in the page. The other is the proxy: with
  `proxy` set, the page may send requests to its origin, and to no other.
- No `innerHTML`, except for the project's own drawings in `src/icons.js` and
  the clock face.
- Relative paths only: the site works under any path, such as a fork's Pages
  address.
- Every picture, sound or font has an entry in `media.json` that says where it
  comes from and under which terms. The leak scan refuses one that does not.
- Types are JSDoc comments, checked by `tsc`. Formatting is Prettier's.
- The code a first visit loads stays under 80 KB, compressed.
- A change that a visitor can see comes with a test that fails without it.
- Keys, tokens and local paths never go into the repository, and personal
  details only on purpose. The leak scan looks for them in the files, every
  commit and the build, and stops an email address too: one meant to be public
  goes into `scan-allow.txt` as a line such as `email you@example.org`.

## Driving the site

For agents that use the site rather than its code:

- The startup screen waits for Enter, which starts it with its sound; Escape
  skips it.
- A link such as `./#projects` opens that window once the startup screen has
  gone, and so does a later change of the hash.
- `window.aero` offers `windows()`, `open(id)`, `close(id)` and `ready`, a
  promise that settles once the startup screen has gone, and `ask(question)`,
  which resolves to the answer AskAnthony gives, as data. It never goes through
  a model.
- `content.json` and `llms.txt`, at the root of the site, hold the person, the
  projects and the notes from `content/`, and a link to every window, as JSON
  and as plain text. The text of other windows is not in them. The page names
  both in its head once `listed` is `true`.
- The Shell window takes typed commands: `help`, `dir`,
  `start <window>`, `type about`, `type projects`, `type notes`,
  `ask <question>`.
- In the accessibility tree the desktop icons are options of a listbox named
  Desktop, each window is a dialog named by its title, and the Start button is
  named Start. A double click or Enter opens an icon; a single click selects it.
