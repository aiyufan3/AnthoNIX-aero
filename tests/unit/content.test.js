import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import music from '../../content/music.js';
import notes from '../../content/notes.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import {
  elsewhere,
  initials,
  musicProblems,
  noteProblems,
  personProblems,
  projectProblems,
} from '../../src/content.js';
import { copyProject } from '../site/make.js';

const made = /** @type {string[]} */ ([]);
after(() => made.forEach((x) => rmSync(x, { recursive: true, force: true })));

// Data of the tests' own, so that changing content/ never breaks them.
const someone = {
  fictional: false,
  name: 'Ada Example',
  role: 'Engineer',
  place: 'Somewhere',
  about: ['One paragraph.'],
  links: [{ label: 'Site', href: 'https://example.com/' }],
};
const project = {
  title: 'Thing',
  year: 2020,
  summary: 'It does a thing.',
  tags: ['one'],
  href: 'https://example.com/thing',
};
const note = { date: '2021-03-04', title: 'A note', text: ['Words.'] };

test('the content in the repository is right', () => {
  assert.deepEqual(personProblems(person), []);
  assert.deepEqual(projectProblems(projects), []);
  assert.deepEqual(noteProblems(notes), []);
  assert.deepEqual(musicProblems(music), []);
});

test('a song is named by its video on YouTube, with a title and an artist; its album and year may be left out', () => {
  const song = { video: 'A2zKARkpDW4', title: 'A song', artist: 'Someone' };
  assert.deepEqual(musicProblems({ mix: 'Mine', tracks: [song] }), []);
  assert.deepEqual(
    musicProblems({
      mix: 'Mine',
      tracks: [{ ...song, album: 'An album', year: 2001 }],
    }),
    [],
  );
  assert.deepEqual(musicProblems({ mix: 'Mine', tracks: [] }), [
    'content/music.js: tracks: must be a list with at least one entry',
  ]);
  assert.deepEqual(
    musicProblems({
      mix: '',
      tracks: [
        { ...song, video: 'https://youtu.be/A2zKARkpDW4' },
        { ...song, artist: '', year: 12, extra: true },
      ],
    }),
    [
      'content/music.js: mix: must be some text',
      'content/music.js: tracks, entry 1, video: must be the eleven letters, digits, "-" and "_" at the end of a YouTube address',
      'content/music.js: tracks, entry 2, extra: is not a known field',
      'content/music.js: tracks, entry 2, artist: must be some text',
      'content/music.js: tracks, entry 2, year: must be a year such as 2026',
    ],
  );
});

test('each mistake is named by its file, its entry and its field', () => {
  assert.deepEqual(personProblems(someone), []);
  assert.deepEqual(
    personProblems({ ...someone, links: [] }),
    [],
    'no links at all',
  );
  const { place, ...nowhere } = someone;
  assert.ok(place);
  assert.deepEqual(personProblems(nowhere), [], 'place may be left out');
  assert.deepEqual(personProblems({ ...someone, name: ' ' }), [
    'content/person.js: name: must be some text',
  ]);
  assert.deepEqual(personProblems({ ...someone, age: 3 }), [
    'content/person.js: age: is not a known field',
  ]);
  // Names that every object has are no exception.
  assert.deepEqual(
    personProblems({ ...someone, constructor: 1, toString: 2 }),
    [
      'content/person.js: constructor: is not a known field',
      'content/person.js: toString: is not a known field',
    ],
  );
  const { role, ...noRole } = someone;
  assert.ok(role);
  assert.deepEqual(personProblems(noRole), [
    'content/person.js: role: is missing',
  ]);
  assert.deepEqual(personProblems({ ...someone, fictional: 'yes' }), [
    'content/person.js: fictional: must be true or false',
  ]);
  for (const href of [
    'javascript:alert(1)',
    'data:text/html,x',
    'example.com',
    'mailto: x',
  ])
    assert.match(
      personProblems({ ...someone, links: [{ label: 'x', href }] })[0],
      /^content\/person.js: links, entry 1, href: must be an address/,
      href,
    );
  assert.match(
    personProblems({ ...someone, links: 'none' })[0],
    /^content\/person.js: links: must be a list/,
  );

  assert.deepEqual(projectProblems([project, { ...project, year: 26 }]), [
    'content/projects.js: entry 2, year: must be a year such as 2026',
  ]);
  const { href, ...noAddress } = project;
  assert.ok(href);
  assert.deepEqual(projectProblems([noAddress]), [], 'href may be left out');
  assert.match(projectProblems([])[0], /at least one entry/);

  for (const date of [
    '2026-02-30',
    '0000-01-01',
    '3000-01-01',
    '2026-1-1',
    'today',
  ])
    assert.deepEqual(
      noteProblems([{ ...note, date }]),
      ['content/notes.js: entry 1, date: must be a date such as "2026-12-16"'],
      date,
    );
  assert.match(
    noteProblems([{ ...note, text: [] }])[0],
    /entry 1, text: must be a list of paragraphs/,
  );
});

test('a monogram takes the first letter of the first and the last word, as a reader sees a letter', () => {
  assert.equal(initials('Mira Tidewell'), 'MT');
  assert.equal(initials('  Åsa  van  Öberg '), 'ÅÖ');
  assert.equal(initials('Åsa Berg'), 'ÅB', 'a letter written as two parts');
  assert.equal(initials('👩‍💻 Ada Lovelace'), 'AL');
  assert.equal(initials('Cher'), 'C');
});

/** @param {Record<string, string>} files @returns {string} What the build said. */
function buildWith(files) {
  const copy = copyProject();
  made.push(copy);
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(copy, name), text);
  const run = spawnSync('node', ['scripts/build.js'], {
    cwd: copy,
    encoding: 'utf8',
  });
  assert.equal(run.status, 1, run.stdout);
  return run.stderr;
}

test('wrong content stops the build, which names the file, the entry and the field, each once', () => {
  const said = buildWith({
    'content/person.js': `export default ${JSON.stringify({ ...someone, name: '' })};`,
    'content/projects.js': `export default ${JSON.stringify([project, { ...project, year: 'soon' }])};`,
    'content/notes.js': `export default ${JSON.stringify([{ ...note, date: '2021-13-01' }])};`,
  });
  assert.match(said, /Fix these:\n/);
  assert.doesNotMatch(said, /aero\.config\.js/);
  for (const line of [
    'content/person.js: name: must be some text',
    'content/projects.js: entry 2, year: must be a year',
    'content/notes.js: entry 1, date: must be a date',
  ]) {
    assert.ok(said.includes(line), line);
    assert.equal(said.split(line).length, 2, `${line} once`);
  }
});

test('a file that several windows import, written wrong, is named once, as itself', () => {
  const said = buildWith({ 'content/person.js': 'export default { name: ;' });
  assert.match(said, /\n {2}content\/person\.js: .*, in line 1\n/);
  assert.equal(said.match(/content\/person\.js/g)?.length, 1);
  assert.doesNotMatch(said, /inside render/);
});

test('a check that fails is said to have failed, not that its window does not load', () => {
  const copy = copyProject();
  made.push(copy);
  const file = join(copy, 'windows/notes.js');
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(
      /export const problems = \(\) => \[[^\]]*\];/s,
      "export const problems = () => { throw new Error('on purpose'); };",
    ),
  );
  const run = spawnSync('node', ['scripts/build.js'], {
    cwd: copy,
    encoding: 'utf8',
  });
  assert.equal(run.status, 1);
  assert.match(
    run.stderr,
    /windows\/notes\.js: checking its content failed: on purpose/,
  );
});

test('a mail link stays in the page whatever its case; any other opens elsewhere', () => {
  assert.equal(elsewhere('mailto:a@example.com'), false);
  assert.equal(elsewhere('MAILTO:a@example.com'), false);
  assert.equal(elsewhere('https://example.com/'), true);
});

/** The project with one window only, and a person with no name. @param {string} id */
function buildWithOnly(id) {
  const copy = copyProject();
  made.push(copy);
  const config = join(copy, 'aero.config.js');
  writeFileSync(
    config,
    readFileSync(config, 'utf8').replace(
      /windows: \[[\s\S]*?\n {2}\],/,
      `windows: [{ id: '${id}', title: 'Only', icon: 'window' }],`,
    ),
  );
  writeFileSync(
    join(copy, 'content/person.js'),
    `export default ${JSON.stringify({ ...someone, name: '' })};`,
  );
  return spawnSync('node', ['scripts/build.js'], {
    cwd: copy,
    encoding: 'utf8',
  });
}

test('each window that names the person checks the person itself', () => {
  for (const id of ['welcome', 'about', 'projects', 'notes']) {
    const run = buildWithOnly(id);
    assert.equal(run.status, 1, id);
    assert.match(
      run.stderr,
      /content\/person\.js: name: must be some text/,
      id,
    );
  }
});

test('a mistake that shows only when a file runs, and a missing export, are named once in that file', () => {
  for (const [broken, said] of [
    [
      'export default { fictional: flase };',
      /\n {2}content\/person\.js: flase is not defined, in line 1\n/,
    ],
    [
      'export const person = {};',
      /\n {2}content\/person\.js: .*does not provide an export named 'default'/,
    ],
  ]) {
    const text = buildWith({
      'content/person.js': /** @type {string} */ (broken),
    });
    assert.match(text, /** @type {RegExp} */ (said));
    assert.equal(
      text.split('\n').filter((line) => line.includes('content/person.js'))
        .length,
      1,
      String(broken),
    );
    assert.doesNotMatch(text, /inside render|aero\.config\.js/);
  }
});

test('a broken file of the desktop is named as itself, and the lines of the configuration carry its name', () => {
  const copy = copyProject();
  made.push(copy);
  writeFileSync(join(copy, 'src/broken.js'), 'export const x = ;');
  const config = join(copy, 'aero.config.js');
  const welcome = join(copy, 'windows/welcome.js');
  writeFileSync(
    welcome,
    `import '../src/broken.js';\n${readFileSync(welcome, 'utf8')}`,
  );
  const run = spawnSync('node', ['scripts/build.js'], {
    cwd: copy,
    encoding: 'utf8',
  });
  assert.match(run.stderr, /\n {2}src\/broken\.js: .*in line 1\n/);
  writeFileSync(
    config,
    readFileSync(config, 'utf8').replace(/tint: '[^']*'/, "tint: 'blue'"),
  );
  const wrong = spawnSync('node', ['scripts/build.js'], {
    cwd: copy,
    encoding: 'utf8',
  });
  assert.match(wrong.stderr, /\n {2}aero\.config\.js: tint: /);
});

test('the page hint is given only when a window uses the page too early', () => {
  const copy = copyProject();
  made.push(copy);
  const welcome = join(copy, 'windows/welcome.js');
  const original = readFileSync(welcome, 'utf8');
  for (const [first, hint] of [
    ['notDefinedAnywhere();', false],
    ['class Card extends HTMLElement {}', true],
  ]) {
    writeFileSync(welcome, `${first}\n${original}`);
    const run = spawnSync('node', ['scripts/build.js'], {
      cwd: copy,
      encoding: 'utf8',
    });
    assert.equal(run.status, 1);
    assert.equal(/inside render/.test(run.stderr), hint, String(first));
  }
});
