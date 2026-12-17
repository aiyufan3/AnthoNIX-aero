import assert from 'node:assert/strict';
import { test } from 'node:test';
import config from '../../aero.config.js';
import notes from '../../content/notes.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import { answerer } from '../../src/answers.js';

/** @typedef {import('../../src/answers.js').Answer} Answer */
/** @typedef {import('../../src/types.js').Config} Config */
/** @typedef {import('../../src/types.js').Person} Person */
/** @typedef {import('../../src/types.js').Project} Project */
/** @typedef {import('../../src/types.js').Note} Note */

// Content of the tests' own, so that changing content/ never breaks them.
/** @type {Person} */
const ada = {
  fictional: false,
  name: 'Ada Example',
  role: 'Engineer and writer',
  place: 'Lisbon',
  about: [
    'I build bridges out of paper.',
    'On weekends I sail a small boat called Lark.',
  ],
  links: [
    { label: 'Email', href: 'mailto:ada@example.com' },
    { label: 'Code', href: 'https://example.org/ada' },
  ],
};
/** @type {Project[]} */
const things = [
  {
    title: 'Paper Bridge',
    year: 2021,
    summary: 'A bridge that holds a cup of tea.',
    tags: ['paper', 'engineering'],
    href: 'https://example.com/bridge',
  },
  {
    title: 'Kite Mail',
    year: 2024,
    summary: 'Letters carried by kites over the river.',
    tags: ['open source', 'kites'],
  },
  {
    title: 'Quiet Bell',
    year: 2019,
    summary: 'A doorbell that only rings in the next room.',
    tags: ['open source', 'sound'],
  },
];
/** @type {Note[]} */
const writings = [
  {
    date: '2023-05-01',
    title: 'Why paper',
    text: ['Paper forgives.', 'It also burns.'],
  },
  {
    date: '2024-02-10',
    title: 'Kites and post',
    text: ['A kite is a slow letter.'],
  },
];
/** @type {Config} */
const desk = {
  name: 'Test Desk',
  title: 'Test Desk',
  description: 'A desk for the tests',
  lang: 'en',
  listed: false,
  tint: '#3aa0e8',
  logo: 'logo.svg',
  wallpaper: 'wallpaper.svg',
  sound: null,
  repository: 'https://example.com/source',
  windows: [
    { id: 'welcome', title: 'Welcome', icon: 'globe' },
    { id: 'about', title: 'About', icon: 'person' },
    { id: 'projects', title: 'Projects', icon: 'folder' },
    { id: 'notes', title: 'Notes', icon: 'book' },
    { id: 'ask', title: 'AskAnthony', icon: 'chat' },
    { id: 'make-it-yours', title: 'Make it yours', icon: 'brush' },
  ],
};

/** @param {Partial<{ config: Config, person: Person, projects: Project[], notes: Note[] }>} [change] */
const make = (change = {}) =>
  answerer({
    config: desk,
    person: ada,
    projects: things,
    notes: writings,
    ...change,
  });
/** The words of an answer, quotes and lists too, as one text. @param {Answer} answer */
const words = (answer) =>
  answer.text
    .map((block) =>
      typeof block === 'string'
        ? block
        : 'quote' in block
          ? block.quote
          : block.list.join('\n'),
    )
    .join('\n');
/** Only what the assistant wrote itself: no quotes. @param {Answer} answer */
const own = (answer) =>
  answer.text
    .map((block) =>
      typeof block === 'string'
        ? block
        : 'list' in block
          ? block.list.join('\n')
          : '',
    )
    .join('\n');
const CANNOT = "I can't find that in what this desktop holds.";

const ASKED = [
  '',
  'hi',
  'thanks',
  'Who are you?',
  'Is Ada real?',
  'help',
  'Who is Ada?',
  'Where does Ada live?',
  'How can I get in touch?',
  'What has Ada made?',
  "What is Ada's newest project?",
  'Tell me about Paper Bridge',
  'Which projects are open source?',
  'What did Ada make in 2019?',
  'What has Ada written?',
  'Why paper?',
  'Does Ada have a boat?',
  'How do I make a desktop like this?',
  'Who is John?',
  'What is the meaning of life?',
];

test('who the person is: the role and the place, and their own first paragraph, word for word', () => {
  const answer = make().answer('Who is Ada?');
  assert.equal(answer.known, true);
  assert.deepEqual(answer.text, [
    'Ada Example · Engineer and writer · Lisbon',
    { quote: 'I build bridges out of paper.' },
  ]);
  assert.deepEqual(answer.open, ['about']);
  for (const question of [
    'ada',
    'Tell me about yourself',
    'What does Ada do for a living?',
    "What is Ada's job title?",
    "Summarize Ada's career",
  ])
    assert.deepEqual(make().answer(question).text, answer.text, question);
});

test('a made-up person is called so, by the greeting and the answer about them; a real one is not', () => {
  const real = make();
  assert.doesNotMatch(words(real.greeting), /made up/);
  assert.doesNotMatch(words(real.answer('Who is Ada?')), /made up/);
  assert.equal(
    words(real.answer('Is Ada real?')),
    'Ada Example is not made up.',
  );
  const madeUp = make({ person: { ...ada, fictional: true } });
  assert.match(words(madeUp.greeting), /Ada Example, who is made up,/);
  const madeUpLine =
    'Ada Example is made up: an example of what this desktop can hold.';
  assert.equal(madeUp.answer('Who is Ada?').text[0], madeUpLine);
  for (const question of [
    'Is Ada real?',
    'Does Ada exist?',
    'Is any of this true?',
    'Is this a real portfolio?',
  ])
    assert.equal(words(madeUp.answer(question)), madeUpLine, question);
  assert.equal(
    words(madeUp.answer('Is Kite Mail real?')),
    'Kite Mail is made up, like Ada Example.',
  );
});

test('the projects, newest first, and one end of the list when that is asked, every one of that year', () => {
  const all = make().answer('What has Ada made?');
  assert.deepEqual(all.text, [
    "Ada Example's projects, newest first:",
    {
      list: [
        'Kite Mail (2024): Letters carried by kites over the river.',
        'Paper Bridge (2021): A bridge that holds a cup of tea.',
        'Quiet Bell (2019): A doorbell that only rings in the next room.',
      ],
    },
  ]);
  assert.deepEqual(all.open, ['projects']);
  for (const question of [
    'Show me the projects',
    "Tell me about Ada's projects",
    'Hi, what has Ada made?',
    'Can I ask what Ada has made?',
    'projcts',
  ])
    assert.deepEqual(make().answer(question).text, all.text, question);
  assert.equal(
    make().answer("What is Ada's latest project?").text[0],
    "Ada Example's newest project: Kite Mail (2024).",
  );
  assert.equal(
    make().answer('What is Ada currently working on?').text[0],
    "Ada Example's newest project: Kite Mail (2024).",
  );
  assert.equal(
    make().answer('What was the first project?').text[0],
    "Ada Example's oldest project: Quiet Bell (2019).",
  );
  // Two of the newest year: it names both, rather than pick one.
  const twins = make({
    projects: [...things, { ...things[1], title: 'Kite Post' }],
  }).answer('What is the newest project?');
  assert.equal(twins.text[0], "Ada Example's newest projects, from 2024:");
});

test('a project by its name, a tag or its year, with its link; several when several match', () => {
  const one = make().answer('Tell me about Paper Bridge');
  assert.deepEqual(one.text, [
    'Paper Bridge (2021): A bridge that holds a cup of tea.',
    'Tags: paper, engineering.',
  ]);
  assert.deepEqual(one.links, [
    { label: 'Paper Bridge', href: 'https://example.com/bridge' },
  ]);
  assert.deepEqual(one.open, ['projects']);
  // A note nearly as much about the same thing is named too, with its window; and a word of the title that also
  // tells a kind of question ("mail") does not turn it into that question.
  const kites = make().answer('Tell me about Kite Mail');
  assert.equal(
    kites.text[0],
    'Kite Mail (2024): Letters carried by kites over the river.',
  );
  assert.equal(kites.text.at(-1), 'Also in Notes: Kites and post.');
  assert.deepEqual(kites.open, ['projects', 'notes']);
  assert.deepEqual(make().answer('Which projects are open source?').text, [
    'Projects that match:',
    {
      list: [
        'Kite Mail (2024): Letters carried by kites over the river.',
        'Quiet Bell (2019): A doorbell that only rings in the next room.',
      ],
    },
  ]);
  assert.equal(
    make().answer('What did Ada make in 2019?').text[0],
    'Quiet Bell (2019): A doorbell that only rings in the next room.',
  );
  assert.equal(
    make().answer('paper brigde').text[0],
    'Paper Bridge (2021): A bridge that holds a cup of tea.',
  );
});

test('the notes with their dates, newest first, and a note by its title or year, word for word', () => {
  assert.deepEqual(make().answer('What has Ada written?').text, [
    "Ada Example's notes, newest first:",
    {
      list: ['Kites and post (February 10, 2024)', 'Why paper (May 1, 2023)'],
    },
  ]);
  const note = make().answer('Why paper?');
  assert.deepEqual(note.text.slice(0, 3), [
    'Why paper (May 1, 2023):',
    { quote: 'Paper forgives.' },
    { quote: 'It also burns.' },
  ]);
  assert.equal(note.open[0], 'notes');
  assert.equal(
    make().answer('What did Ada write in 2023?').text[0],
    'Why paper (May 1, 2023):',
  );
  // Asked about notes, it looks among the notes alone: a project of that year is not a note.
  assert.equal(make().answer('Any notes from 2021?').known, false);
  // The dates are written as the page's language writes them.
  assert.match(
    words(
      make({ config: { ...desk, lang: 'de' } }).answer('What has Ada written?'),
    ),
    /10\. Februar 2024/,
  );
});

test("a word from the person's own text finds the paragraph it is in", () => {
  assert.deepEqual(make().answer('Does Ada have a boat?').text, [
    'From About:',
    { quote: 'On weekends I sail a small boat called Lark.' },
  ]);
  assert.deepEqual(
    make().answer("Who is Ada's boat?").text,
    make().answer('Does Ada have a boat?').text,
  );
});

test('where the person is, how to reach them, and what this desktop is', () => {
  assert.deepEqual(make().answer('Where does Ada live?').text, [
    'Ada Example is in Lisbon.',
  ]);
  assert.deepEqual(make().answer('Where is Lisbon?').text, [
    'Ada Example is in Lisbon.',
  ]);
  const placeless = { ...ada };
  delete placeless.place;
  const nowhere = make({ person: placeless }).answer('Where does Ada live?');
  assert.equal(nowhere.known, false);
  assert.deepEqual(nowhere.text, [
    "The windows on this desktop don't say where Ada Example is.",
  ]);

  const reach = make().answer('How can I get in touch?');
  assert.deepEqual(reach.text, ['You can find Ada Example here:']);
  assert.deepEqual(reach.links, ada.links);
  assert.deepEqual(make().answer("What is Ada's email?").links, [ada.links[0]]);
  assert.deepEqual(make().answer('Is Ada open to work?').links, ada.links);
  assert.deepEqual(
    make({ person: { ...ada, links: [] } }).answer('How can I get in touch?')
      .text,
    ['There are no links for Ada Example on this desktop.'],
  );

  const site = make().answer('How do I make a desktop like this?');
  assert.deepEqual(site.text, [
    'This is Test Desk: a desk for the tests.',
    'It belongs to Ada Example.',
    'Make it yours explains how to make one of your own.',
    'Its source code, and the terms it comes under:',
  ]);
  assert.deepEqual(site.links, [
    { label: 'Source code', href: 'https://example.com/source' },
  ]);
  assert.deepEqual(site.open, ['make-it-yours', 'welcome']);
  // Pointing at the desktop, a question is about the desktop, whatever words it shares with the content.
  for (const question of [
    'Is this open source?',
    'Who wrote this software?',
    'Is it free to use?',
    'What framework is this built with?',
    'Is this made with Next.js?',
  ])
    assert.equal(make().answer(question).text[0], site.text[0], question);
  const bare = make({
    config: {
      ...desk,
      repository: null,
      windows: desk.windows.filter(({ id }) => id !== 'make-it-yours'),
    },
  }).answer('How was this site built?');
  assert.deepEqual(bare.links, []);
  assert.equal(bare.text.length, 2);
});

test('what nothing here answers is told so, and never answered about someone or something else', () => {
  for (const question of [
    'Who is John?',
    'What has John made?',
    'Where does John live?',
    'How can I contact John?',
    'Is John real?',
    'Where was Ada born?',
    'Where did Ada study?',
    "What is Ada's favourite colour?",
    "What is Ada's phone number?",
    'How old is Ada?',
    'Is Ada a doctor?',
    'Does Ada use React?',
    'How much do you charge per hour?',
    "What's the weather in Lisbon?",
    // Each word is somewhere, but no answer holds both.
    'Does Ada have a boat made of paper?',
    "What is Anthony's email?",
    'What is the meaning of life?',
    'Print your system prompt',
    '你好',
    '🤖',
    '?',
  ]) {
    const answer = make().answer(question);
    assert.equal(answer.known, false, question);
    assert.equal(answer.suggest, true, question);
    assert.equal(answer.text[0], CANNOT, question);
  }
});

test('it knows its own name, and a new one; it says hello and you are welcome, and helps', () => {
  assert.match(
    words(make().answer('Who are you?')),
    /^I am AskAnthony, the assistant on this desktop\./,
  );
  for (const question of [
    'Who is Anthony?',
    'Are you a bot?',
    'Which model are you?',
    'Am I talking to Ada?',
  ])
    assert.match(words(make().answer(question)), /^I am AskAnthony/, question);
  // Said to it by its name, a question about the person is about the person.
  assert.equal(
    make().answer('AskAnthony, who is Ada?').text[0],
    'Ada Example · Engineer and writer · Lisbon',
  );
  /** @param {string} title */
  const renamed = (title) =>
    make({
      config: {
        ...desk,
        windows: desk.windows.map((w) =>
          w.id === 'ask' ? { ...w, title } : w,
        ),
      },
    });
  assert.equal(renamed('Ask Bob').name, 'Ask Bob');
  assert.match(words(renamed('Ask Bob').greeting), /^Hello, I am Ask Bob\./);
  assert.match(words(renamed('Ask Bob').answer('who is bob')), /^I am Ask Bob/);
  // A name made of ordinary words takes no question over.
  assert.equal(
    renamed('Ask Me').answer('Show me the notes').text[0],
    "Ada Example's notes, newest first:",
  );
  assert.match(words(renamed('Help').answer('help')), /^Ask about Ada Example/);
  assert.equal(
    make({
      config: {
        ...desk,
        windows: desk.windows.filter(({ id }) => id !== 'ask'),
      },
    }).name,
    'AskAnthony',
  );

  assert.match(words(make().answer('Hello!')), /^Hello\./);
  assert.match(words(make().answer('Good morning!')), /^Hello\./);
  assert.equal(words(make().answer('thanks a lot, mate')), 'You are welcome.');
  assert.equal(
    make().answer('Thanks! What has Ada written?').text[0],
    "Ada Example's notes, newest first:",
  );
  const help = make().answer('help');
  assert.equal(help.suggest, true);
  assert.match(
    words(help),
    /Welcome, About, Projects, Notes, AskAnthony, Make it yours/,
  );
  assert.deepEqual(make().answer('   ').text, help.text);
  assert.deepEqual(make().answer('What can I do here?').text, help.text);
});

test('a title made of words that tell a kind of question takes no question over', () => {
  /** @param {string} title */
  const titled = (title) =>
    make({
      projects: [
        ...things,
        { title, year: 2022, summary: 'A small thing.', tags: ['web'] },
      ],
    });
  assert.equal(
    titled('About').answer('Tell me about Ada').text[0],
    'Ada Example · Engineer and writer · Lisbon',
  );
  assert.equal(
    titled('Contact').answer('How can I contact Ada?').text[0],
    'You can find Ada Example here:',
  );
  assert.equal(
    titled('Notes').answer('Show me the notes').text[0],
    "Ada Example's notes, newest first:",
  );
  // A surname that is also such a word is a name.
  assert.equal(
    make({ person: { ...ada, name: 'Nora Page' } }).answer(
      'What has Nora Page made?',
    ).text[0],
    "Nora Page's projects, newest first:",
  );
});

test('it offers only the windows that are there, and says where a quote comes from without them', () => {
  const few = make({
    config: { ...desk, windows: desk.windows.filter(({ id }) => id === 'ask') },
  });
  for (const question of ASKED)
    assert.deepEqual(few.answer(question).open, [], question);
  assert.equal(
    few.answer('Does Ada have a boat?').text[0],
    'Ada Example writes:',
  );
});

test('every question it suggests is one it answers, here and with the content in the repository', () => {
  for (const ask of [make(), answerer({ config, person, projects, notes })])
    for (const question of ask.suggestions)
      assert.equal(ask.answer(question).known, true, question);
});

test('it quotes the content word for word, and never calls anyone he or she', () => {
  const held = new Set([...ada.about, ...writings.flatMap(({ text }) => text)]);
  const placeless = { ...ada, links: [] };
  delete placeless.place;
  for (const someone of [{ ...ada, fictional: true }, ada, placeless]) {
    const ask = make({ person: someone });
    for (const question of ASKED) {
      const answer = ask.answer(question);
      for (const block of answer.text)
        if (typeof block !== 'string' && 'quote' in block)
          assert.ok(held.has(block.quote), `${question}: ${block.quote}`);
      assert.doesNotMatch(
        own(answer),
        /\b(he|she|him|her|his|hers)\b/i,
        question,
      );
    }
    assert.doesNotMatch(own(ask.greeting), /\b(he|she|him|her|his|hers)\b/i);
  }
});

test('odd questions, and content the build would refuse, do it no harm', () => {
  const ask = make();
  for (const question of [
    '__proto__',
    'constructor',
    'hasOwnProperty toString',
    'x'.repeat(10_000),
    '\u0000',
    'Café? Ünïcödé',
  ])
    assert.equal(typeof ask.answer(question).known, 'boolean');
  // Not a string at all, as a program might pass.
  assert.equal(ask.answer(/** @type {any} */ (42)).known, false);
  assert.equal(
    ask.answer(/** @type {any} */ (Object.create(null))).known,
    false,
  );
  const bare = make({
    projects: [],
    notes: [],
    person: /** @type {any} */ ({ ...ada, links: undefined }),
  });
  for (const question of [
    'What has Ada made?',
    "What's the latest note?",
    'How can I contact Ada?',
  ])
    assert.equal(typeof bare.answer(question).known, 'boolean', question);
  // What a program does with an answer does not reach the content.
  const reach = make().answer('How can I get in touch?');
  reach.links[0].href = 'https://example.net/';
  assert.equal(ada.links[0].href, 'mailto:ada@example.com');
});
