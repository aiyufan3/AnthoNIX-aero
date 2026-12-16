import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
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
  assert.match(
    page,
    /<link\s+rel="alternate"\s+type="application\/json"\s+href="content.json"/,
  );
  assert.match(
    page,
    /<link\s+rel="alternate"\s+type="text\/plain"\s+href="llms.txt"/,
  );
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
