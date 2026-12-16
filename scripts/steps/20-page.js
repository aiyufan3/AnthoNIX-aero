// Writes index.html from src/page.html, with the configuration in its head and in its text.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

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
    tint: config.tint,
    logo: escapeHtml(encodeURI(config.logo)),
    robots: config.listed ? 'index, follow' : 'noindex, nofollow',
    // Inside a script element only "<" could end it early.
    config: JSON.stringify(config).replaceAll('<', '\\u003c'),
  };
  const template = await readFile(join(root, 'src/page.html'), 'utf8');
  const page = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values))
      throw new Error(`src/page.html asks for an unknown {{${key}}}`);
    return values[key];
  });
  await writeFile(join(out, 'index.html'), page);
  return config.listed
    ? 'open to search engines'
    : 'hidden from search engines';
}
