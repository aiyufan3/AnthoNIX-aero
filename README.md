# AnthoNIX Aero

A Frutiger Aero desktop for the web: glass windows over a bright sea, a desktop
shell in the style of Windows Vista, and a portfolio that you fill from one
folder. Plain JavaScript and CSS, with no runtime dependencies. Made to be
forked, and to be read and driven by AI agents.

[![CI](https://github.com/rockaneroll/AnthoNIX-aero/actions/workflows/ci.yml/badge.svg)](https://github.com/rockaneroll/AnthoNIX-aero/actions/workflows/ci.yml)

**[Open the live desktop](https://rockaneroll.github.io/AnthoNIX-aero/)**

![AnthoNIX Aero, a Frutiger Aero desktop for the web: its logo beside the desktop, with the About and Projects windows open over the sea](docs/social-preview.png)

## What is in it

- **Windows** that move, size, fill a half or the whole desktop, go down to
  the taskbar and come back the size they were. On a phone each is a sheet with
  three heights.
- **A desktop of its time.** A click selects an icon and a double click opens
  it; a box drawn on the empty desktop selects several; the arrow keys walk
  between them.
- **A taskbar** with a button for every open window, a Start menu, and the
  time, which opens a month of the calendar and a clock face.
- **A startup screen** where bubbles rise towards the light, to a sound made
  for it. Escape skips it.
- **AskAnthony**, an assistant that answers questions about the person and the
  desktop from what its windows hold: it quotes and lists, and opens the window
  that says more. When it is not sure, it says it cannot find the answer
  rather than guess. It needs no server and no model.
- **Music**, a player as the media players of that time were: the picture
  above, the list of songs, and a bar of dark glass with a round play button
  that glows blue. The songs play in YouTube's own player, which comes only
  when one is asked for, with its picture in sight.
- **A Shell window**, a command line for anyone who would rather type: `dir`,
  `start`, `type`, `ask`, `date` and more.
- **Your content as data.** A person, their projects and their notes live in
  `content/`. It comes with a made-up person, Mira Tidewell, and says so.
- **Ready for AI agents.** `AGENTS.md` for the code, `content.json` and
  `llms.txt` for the content, links such as `./#projects`, and `window.aero`
  for scripts, which can ask questions too.
- **For every reader.** The keyboard reaches every window, icon and menu, and
  it all works with less motion and with the reader's own colours. A strict
  Content Security Policy that lets in the page's own files, YouTube's player
  in a frame for Music, and your proxy if you add one; and under 80 KB of
  compressed code on the first visit.

| The startup screen                                                               | A box selection, and the calendar                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Bubbles rising around the logo](docs/screenshots/startup.jpg)                  | ![Icons selected by a box, and the calendar open](docs/screenshots/calendar.jpg)                                                                                                                                                                                                            |
| **AskAnthony**                                                                   | **Music**                                                                                                                                                                                                                                                                                   |
| ![AskAnthony answering which projects are open source](docs/screenshots/ask.jpg) | ![Music with its list of songs, before one plays](docs/screenshots/music.jpg)                                                                                                                                                                                                               |
| **The Shell window**                                                             | **On a phone**                                                                                                                                                                                                                                                                              |
| ![The Shell window listing notes](docs/screenshots/shell.jpg)                    | <img src="docs/screenshots/phone.jpg" alt="About as a sheet on a phone" width="30%"> <img src="docs/screenshots/phone-ask.jpg" alt="AskAnthony listing the projects on a phone" width="30%"> <img src="docs/screenshots/phone-startup.jpg" alt="The startup screen on a phone" width="30%"> |

AskAnthony can also have a language model answer, through a small proxy of
your own that keeps the model's key. This repository holds none:
[docs/proxy.md](docs/proxy.md) is the brief for building one, written so that
an AI coding agent can build it from that page alone, with a check that says
whether it keeps to the brief. Without a proxy, AskAnthony answers from the
desktop, as it does here.

## Make it yours

1. Fork this repository, or press **Use this template**.
2. In `aero.config.js`, change the name, the texts and the tint, and set
   `repository` to your own address. The pictures, the startup sound and the
   list of windows are there too. At the top of this README, point the CI badge
   and the link to the live desktop at your own repository and site, and change
   the picture, which shows this project's name and logo.
3. Put yourself in `content/`: `person.js`, `projects.js` and `notes.js`. Set
   `fictional` to `false` in `person.js`. A new project or note is one more
   entry in its file, and AskAnthony knows it at once. To give the assistant
   another name, change the title of its window, `ask`. Your songs go in
   `music.js`: a title, an artist, and the id at the end of the song's YouTube
   address.
4. In your repository, open **Settings → Pages** and choose **GitHub Actions**
   as the source. A fork also needs its workflows turned on, in the **Actions**
   tab. Every push to `main` then publishes the site.
5. When you are ready to be found, set `listed` to `true` in `aero.config.js`.
   Until then the page asks search engines to stay away.
6. To have a language model answer too, build the proxy that
   [docs/proxy.md](docs/proxy.md) describes, yourself or with an AI agent, and
   set `proxy` in `aero.config.js` to its address.

`npm run build` checks these files, and names the file, the entry and the field
when something is wrong.

A new window is one more entry in the list of windows, and one file in
`windows/`, with its styles, if any, in a file of the same name ending in
`.css`: see [AGENTS.md](AGENTS.md#adding-a-window).

The startup screen plays its sound after a press, since a browser plays nothing
before one. Set `sound` to `null` and it runs at once, without a sound.

The logo is also the page's icon. A browser that shows no SVG icon in its tabs,
and a phone's home screen, need small pictures made from it: after changing the
logo, run `npm install` and `npx playwright install chromium` once, and then
`npm run icons`. Until you do, the build leaves out the old ones and the page
shows the logo alone.

A picture or sound for a window goes into `windows/`, with a line in
`media.json` that says where it comes from and under which terms; so do a logo
and a wallpaper of your own. The leak scan asks for that line, and stops keys,
addresses and other things that should not be public. It stops a real email
address too: to publish yours, add a line such as `email you@example.org`, with
your own address, to `scan-allow.txt`. It is then allowed everywhere: in the
files, the history and the built site.

## Use it

| To                         | With a mouse                                                                   | With keys                                                       | On a phone                                  |
| -------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------- |
| Select icons               | Click one; Ctrl or ⌘ and click for more; Shift and click for a run; drag a box | Arrow keys; Shift and arrows for a run; Ctrl or ⌘ and A for all |                                             |
| Open                       | Double-click an icon                                                           | Enter                                                           | Tap an icon                                 |
| Move a window              | Drag the title bar                                                             | Arrow keys, while the window has the focus                      |                                             |
| Size a window              | Drag an edge or a corner                                                       | Shift and arrow keys                                            | Pull the title bar up or down               |
| Fill a half                | Drag to the left or right edge and wait a moment                               |                                                                 |                                             |
| Fill the desktop           | Drag to the top, or double-click the title bar                                 | The button in the title bar                                     | The button in the title bar                 |
| See the calendar           | Click the time                                                                 | Tab to the time, then Enter                                     | Tap the time                                |
| Start, or skip the startup | Click to start it; click again to skip the rest                                | Enter to start it; Escape to skip it                            | Tap to start it; tap again to skip the rest |
| Ask a question             | Type it in AskAnthony, or click a question it offers                           | Type it, then Enter                                             | Tap a question it offers, or type one       |
| Close                      | The red button                                                                 | Escape                                                          | The red button                              |

## For AI agents

- **To work on the code**, read [AGENTS.md](AGENTS.md): the commands, where
  everything is, how to make the desktop someone's own and how to add a window.
- **To read the site**, fetch `content.json` or `llms.txt` from its root: the
  person, the projects and the notes from `content/`, and a link to every
  window.
- **To drive the site**, press Escape to skip the startup screen, open a link
  such as `./#projects`, call `window.aero.open('projects')`, or type into the
  Shell window.
- **To ask it something**, call `await window.aero.ask('What has Mira made?')`:
  the answer AskAnthony gives, as data, with the content's own words. It never
  goes through a model, so it costs nothing and gives the same answer each
  time. `src/answers.js` answers the same way outside a browser.

## Run it

You need [Node.js](https://nodejs.org) 22.15 or later and nothing else.

```bash
git clone https://github.com/rockaneroll/AnthoNIX-aero.git
cd AnthoNIX-aero
npm start
```

Then open the address it prints. To work on the code, run `npm install`, then
`npm run check`, and `npx playwright install chromium webkit` with
`npm run e2e`.

## How it is put together

| Folder           | What is in it                                                          |
| ---------------- | ---------------------------------------------------------------------- |
| `src/`           | The desktop itself                                                     |
| `windows/`       | One file for each window                                               |
| `content/`       | The person, the projects and the notes that the windows show           |
| `brand/`         | The default logo, its icons and the wallpaper, with terms of their own |
| `sounds/`        | The startup sound, made from sine waves and noise                      |
| `scripts/steps/` | The build: small numbered steps, run in order                          |
| `docs/`          | The pictures in this file, and the brief for a proxy                   |

## Licence

The code is under the [MIT licence](LICENSE). The name, the logo and the
default wallpaper are not: see [NOTICE.md](NOTICE.md). The songs of the sample
mix are not in this repository either: Music plays them from YouTube, under
YouTube's terms. Not affiliated with Microsoft.
