import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import notes from '../../content/notes.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import {
  initials,
  noteProblems,
  personProblems,
  projectProblems,
} from '../../src/content.js';
import { copyProject } from '../site/make.js';

const made = /** @type {string[]} */ ([]);
after(() => made.forEach((x) => rmSync(x, { recursive: true, force: true })));

test('the content in the repository is right', () => {
  assert.deepEqual(personProblems(person), []);
  assert.deepEqual(projectProblems(projects), []);
  assert.deepEqual(noteProblems(notes), []);
});

test('each mistake is named by its file, its entry and its field', () => {
  const good = { ...person, links: [] };
  assert.deepEqual(personProblems(good), [], 'no links at all is fine');
  assert.deepEqual(personProblems({ ...good, name: ' ' }), [
    'content/person.js: name: must be some text',
  ]);
  assert.deepEqual(personProblems({ ...good, age: 3 }), [
    'content/person.js: age: is not a known field',
  ]);
  const { role, ...noRole } = good;
  assert.ok(role);
  assert.deepEqual(personProblems(noRole), [
    'content/person.js: role: is missing',
  ]);
  assert.match(
    personProblems({ ...good, fictional: 'yes' })[0],
    /^content\/person.js: fictional: must be true or false$/,
  );
  assert.match(
    personProblems({
      ...good,
      links: [{ label: 'x', href: 'javascript:alert(1)' }],
    })[0],
    /^content\/person.js: links, entry 1, href: must be an address/,
  );
  assert.match(
    personProblems({ ...good, links: 'none' })[0],
    /^content\/person.js: links: must be a list/,
  );
  const project = projects[0];
  assert.deepEqual(projectProblems([project, { ...project, year: 26 }]), [
    'content/projects.js: entry 2, year: must be a year such as 2026',
  ]);
  const { href, ...noAddress } = project;
  assert.ok(href);
  assert.deepEqual(projectProblems([noAddress]), [], 'href may be left out');
  assert.match(projectProblems([])[0], /at least one entry/);
  assert.deepEqual(noteProblems([{ ...notes[0], date: '2026-02-30' }]), [
    'content/notes.js: entry 1, date: must be a date such as "2026-12-16"',
  ]);
  assert.match(
    noteProblems([{ ...notes[0], text: [] }])[0],
    /entry 1, text: must be a list of paragraphs/,
  );
});

test('a monogram takes the first letters of the first and the last name', () => {
  assert.equal(initials('Mira Tidewell'), 'MT');
  assert.equal(initials('  Åsa  van  Öberg '), 'ÅÖ');
  assert.equal(initials('Cher'), 'C');
});

test('wrong content stops the build, which names the file, the entry and the field', () => {
  const project = copyProject();
  made.push(project);
  const file = join(project, 'content/notes.js');
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace('2026-11-20', '2026-13-01'),
  );
  const run = spawnSync('node', ['scripts/build.js'], {
    cwd: project,
    encoding: 'utf8',
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /content\/notes.js: entry 1, date: must be a date/);
});
