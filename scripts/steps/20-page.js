// Writes index.html from src/page.html, with the configuration in its head and in its text, and theme.css with its
// tint, its wallpaper and the shape of its logo, so that the first picture the page draws has them already.
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { iconsFor } from '../lib/icons.js';
import { isFile, load } from '../lib/load.js';

const TYPES = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
};
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** @param {string} text */
const escapeHtml = (text) =>
  text.replace(
    /[&<>"]/g,
    (c) => ESCAPES[/** @type {keyof typeof ESCAPES} */ (c)],
  );

/** @param {import('../build.js').Build} build */
export async function run({ root, out, config }) {
  /** @type {Record<string, string>} */
  const values = {
    name: escapeHtml(config.name),
    title: escapeHtml(config.title),
    description: escapeHtml(config.description),
    lang: config.lang,
    tint: escapeHtml(config.tint),
    logo: escapeHtml(encodeURI(config.logo)),
    logoType:
      TYPES[
        /** @type {keyof typeof TYPES} */ (extname(config.logo).toLowerCase())
      ],
    robots: config.listed ? 'index, follow' : 'noindex, nofollow',
    // Inside a script element only "<" could end it early.
    config: JSON.stringify(config).replaceAll('<', '\\u003c'),
    // Written now and shown by startup.js, so that it never pushes the name up when it appears.
    enter: config.sound
      ? '<button type="button" class="startup-enter">Enter</button>'
      : '',
  };
  // The .ico says it is 32 pixels across, so that a browser that can draw the logo itself at any size prefers that.
  const icons = iconsFor(root, config.logo);
  values.icons = icons
    ? [
        `<link rel="icon" href="${escapeHtml(encodeURI(icons.ico))}" sizes="32x32" />`,
        `<link rel="apple-touch-icon" href="${escapeHtml(encodeURI(icons.touch))}" />`,
      ].join('\n    ')
    : '';
  // A window's own styles, in windows/<id>.css.
  values.styles = config.windows
    .filter(({ id }) => isFile(root, `windows/${id}.css`))
    .map(
      ({ id }) =>
        `<link rel="stylesheet" href="windows/${escapeHtml(id)}.css" />`,
    )
    .join('\n    ');
  // The person, the projects and the notes, for programs. Always at the root; the page names them only once
  // search engines are let in, as it says nothing to those before then.
  values.alternates = config.listed
    ? [
        '<link rel="alternate" type="application/json" href="content.json" title="The person, the projects and the notes, as JSON" />',
        '<link rel="alternate" type="text/plain" href="llms.txt" title="The person, the projects and the notes, for language models" />',
      ].join('\n    ')
    : '';
  // The addresses that the configured windows show in frames: the page's security policy lets those in, and no
  // other. The configuration check has made sure that each is "https://" and a host.
  const frames = new Set();
  for (const { id } of config.windows) {
    const module = await load(join(root, `windows/${id}.js`));
    for (const address of Array.isArray(module.frames) ? module.frames : [])
      frames.add(String(address));
  }
  values.frames = frames.size ? `; frame-src ${[...frames].join(' ')}` : '';
  // The proxy that AskAnthony asks, when there is one: the page may send it questions, and talk to nothing else. The
  // configuration check has made sure that it is a plain address.
  values.connect = config.proxy
    ? `; connect-src ${new URL(config.proxy).origin}`
    : '';
  const template = await readFile(join(root, 'src/page.html'), 'utf8');
  const page = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values))
      throw new Error(`src/page.html asks for an unknown {{${key}}}`);
    return values[key];
  });
  // A value that is left empty leaves no empty line behind.
  await writeFile(join(out, 'index.html'), page.replace(/\n[ \t]*(?=\n)/g, ''));
  // The configuration check allows only "#" and hex digits in the tint, and a plain path for the wallpaper.
  await writeFile(
    join(out, 'theme.css'),
    `:root {\n  --tint: ${config.tint};\n}\n\nbody {\n  background-image: url("${encodeURI(config.wallpaper)}");\n}\n\n` +
      // The light that crosses the logo on the startup screen keeps to the logo's own shape.
      `.startup-glint {\n  -webkit-mask: url("${encodeURI(config.logo)}") center / contain no-repeat;\n  mask: url("${encodeURI(config.logo)}") center / contain no-repeat;\n}\n`,
  );
  return config.listed
    ? 'open to search engines'
    : 'hidden from search engines';
}
