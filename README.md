# AnthoNIX Aero

A Frutiger Aero desktop for the web: glass windows over a bright sea, in plain
JavaScript and CSS with no runtime dependencies.

Under construction. The startup screen, the desktop, its windows, the taskbar,
the Start menu and the content windows work; an assistant comes next.

It comes with a made-up person, Mira Tidewell, so that every window has
something to show. The windows say she is made up.

## Run it

You need [Node.js](https://nodejs.org) 22.15 or later and nothing else.

```bash
git clone https://github.com/aiyufan3/AnthoNIX-aero.git
cd AnthoNIX-aero
npm start
```

Then open the address it prints.

## Use it

| To               | With a mouse                                     | With keys, while the window has the focus | On a phone                    |
| ---------------- | ------------------------------------------------ | ----------------------------------------- | ----------------------------- |
| Move             | Drag the title bar                               | Arrow keys                                |                               |
| Size             | Drag an edge or a corner                         | Shift and arrow keys                      | Pull the title bar up or down |
| Fill a half      | Drag to the left or right edge and wait a moment |                                           |                               |
| Fill the desktop | Drag to the top, or double-click the title bar   | The button in the title bar               | The button in the title bar   |
| Close            | The red button                                   | Escape                                    | The red button                |

## Make it yours

Change `aero.config.js`: the name, the texts, the tint, the pictures, the
startup sound and the list of windows are all there. A new window is one more
entry in that list of windows, and one file in `windows/`.

Then put yourself in `content/`: `person.js`, `projects.js` and `notes.js`, and
set `fictional` to `false` in `person.js`. A new project or note is one more
entry in its file.

The leak scan stops a real email address, so that none is published by mistake.
To publish yours, add a line such as `email you@example.org`, with your own
address, to `scan-allow.txt`. It is then allowed everywhere: in the files, the
history and the built site.

`npm run build` checks these files and names the file, the entry and the field
when something is wrong.

The startup screen plays its sound after a press, since a browser plays nothing
before one. Set `sound` to `null` and it runs at once, without a sound and
without waiting.

The logo is also the page's icon. A browser that shows no SVG icon in its tabs,
and a phone's home screen, need small pictures made from it: after changing the
logo, run `npm install` and `npx playwright install chromium` once, and then
`npm run icons`.
Until you do, the build leaves out the old ones and the page shows the logo
alone.

A picture or sound for a window goes into `windows/` as well. It needs a line in
`media.json` that says where it comes from and under which terms, and so do a
logo and a wallpaper of your own. The leak scan asks for that line, and also
stops keys, addresses and other things that should not be public.

## How it is put together

| Folder           | What is in it                                                          |
| ---------------- | ---------------------------------------------------------------------- |
| `src/`           | The desktop itself                                                     |
| `windows/`       | One file for each window                                               |
| `content/`       | The person, the projects and the notes that the windows show           |
| `brand/`         | The default logo, its icons and the wallpaper, with terms of their own |
| `sounds/`        | The startup sound, made from sine waves and noise                      |
| `scripts/steps/` | The build: small numbered steps, run in order                          |

To work on the code, run `npm install`, then `npm run check` and
`npx playwright install chromium webkit` with `npm run e2e`.

## Licence

The code is under the [MIT licence](LICENSE). The name, the logo and the
default wallpaper are not: see [NOTICE.md](NOTICE.md). Not affiliated with
Microsoft.
