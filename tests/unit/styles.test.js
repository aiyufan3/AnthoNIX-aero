import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '../..');
const sheets = [
  ...readdirSync(join(root, 'src/styles')).map((name) =>
    join('src/styles', name),
  ),
  ...readdirSync(join(root, 'windows'))
    .filter((name) => name.endsWith('.css'))
    .map((name) => join('windows', name)),
];

/** The text of a sheet without its comments and without the blocks of a given media query. @param {string} css @param {string} query */
function without(css, query) {
  let text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (;;) {
    const at = text.indexOf(query);
    if (at < 0) return text;
    let depth = 0;
    let end = text.indexOf('{', at);
    for (; end < text.length; end += 1) {
      if (text[end] === '{') depth += 1;
      else if (text[end] === '}' && --depth === 0) break;
    }
    text = text.slice(0, at) + text.slice(end + 1);
  }
}

test('a hover look is given only where a pointer can hover, so that a finger leaves none behind', () => {
  for (const sheet of sheets) {
    const left = without(
      readFileSync(join(root, sheet), 'utf8'),
      '@media (hover: hover)',
    );
    assert.doesNotMatch(left, /:hover/, sheet);
  }
});
