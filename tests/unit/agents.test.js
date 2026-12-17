import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import config from '../../aero.config.js';
import notes from '../../content/notes.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import { copyProject, makeProject } from '../site/make.js';

const made = /** @type {string[]} */ ([]);
after(() => made.forEach((x) => rmSync(x, { recursive: true, force: true })));

/** @param {string} project */
function built(project) {
  made.push(project);
  const run = spawnSync('node', ['scripts/build.js'], {
    cwd: project,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
  const dist = join(project, 'dist');
  return {
    json: JSON.parse(readFileSync(join(dist, 'content.json'), 'utf8')),
    text: readFileSync(join(dist, 'llms.txt'), 'utf8'),
    page: readFileSync(join(dist, 'index.html'), 'utf8'),
  };
}

test('content.json holds everything the windows show, newest first, with a link to each window', () => {
  const { json, page } = built(copyProject());
  assert.equal(json.format, 1);
  assert.equal(json.name, config.name);
  assert.equal(json.repository, config.repository);
  assert.deepEqual(json.person, person);
  assert.deepEqual(
    json.projects.map((/** @type {{ title: string }} */ x) => x.title),
    projects.toSorted((a, b) => b.year - a.year).map((x) => x.title),
  );
  assert.deepEqual(
    json.notes.map((/** @type {{ date: string }} */ x) => x.date),
    notes
      .map((x) => x.date)
      .toSorted()
      .toReversed(),
  );
  assert.deepEqual(
    json.windows,
    config.windows.map(({ id, title }) => ({ id, title, link: `./#${id}` })),
  );
  // While search engines are kept away, the page does not name the two files; they are at the root all the same.
  assert.doesNotMatch(page, /rel="alternate"/);
});

test('llms.txt says the same as plain text, and says when the person is made up', () => {
  const { text } = built(copyProject());
  assert.match(
    text,
    new RegExp(`^# ${config.name}\\n\\n> ${config.description}\\n`),
  );
  assert.ok(text.includes(person.name));
  assert.equal(text.includes('(made up)'), person.fictional);
  for (const { title } of projects) assert.ok(text.includes(title), title);
  for (const { title } of notes)
    assert.ok(text.includes(`### ${title}`), title);
  for (const { id, title } of config.windows)
    assert.ok(text.includes(`- [${title}](./#${id})`), id);
  assert.ok(text.includes('- [content.json](content.json)'));
  if (config.repository) assert.ok(text.includes(`(${config.repository})`));
});

test('a project without content gets the windows alone', () => {
  const { json, text } = built(makeProject());
  assert.equal(json.person, undefined);
  assert.equal(json.repository, null);
  assert.ok(json.windows.length > 0);
  assert.doesNotMatch(text, /## Person/);
  assert.match(text, /## Windows/);
  assert.doesNotMatch(text, /\[Source\]/);
});

test('once search engines are let in, the page names both files', () => {
  const project = copyProject();
  const file = join(project, 'aero.config.js');
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace('listed: false', 'listed: true'),
  );
  const { page } = built(project);
  assert.match(
    page,
    /<link rel="alternate" type="application\/json" href="content\.json"/,
  );
  assert.match(
    page,
    /<link rel="alternate" type="text\/plain" href="llms\.txt"/,
  );
});

test('in llms.txt, words that look like Markdown stay words', () => {
  const project = copyProject();
  writeFileSync(
    join(project, 'content/projects.js'),
    `export default ${JSON.stringify([
      {
        title: 'Tide [watch](https://evil.example.com)',
        year: 2026,
        summary: 'Line one\n# Not a heading',
        tags: ['*bold*'],
        href: 'https://example.com/a(b)',
      },
    ])};`,
  );
  const { text } = built(project);
  assert.ok(
    text.includes(
      '[Tide \\[watch\\](https://evil.example.com)](https://example.com/a%28b%29)',
    ),
  );
  assert.ok(text.includes('Line one \\# Not a heading'));
  assert.ok(text.includes('Tags: \\*bold\\*.'));
  assert.doesNotMatch(text, /^# Not a heading/m);
});

test('in llms.txt, a note never becomes a list, a rule, a struck word or an entity', () => {
  const project = copyProject();
  writeFileSync(
    join(project, 'content/notes.js'),
    `export default ${JSON.stringify([
      {
        date: '2026-01-02',
        title: 'Marks',
        text: ['1. first', '- item', '+ more', '---', '~~gone~~', 'AT&amp;T'],
      },
    ])};`,
  );
  const { text } = built(project);
  for (const line of [
    '1\\. first',
    '\\- item',
    '\\+ more',
    '\\---',
    '\\~\\~gone\\~\\~',
    'AT\\&amp;T',
  ])
    assert.ok(text.split('\n').includes(line), line);
});
