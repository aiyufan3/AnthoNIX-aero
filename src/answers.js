// The assistant's own answers, for when no language model is at hand. It looks for the words of a question in what
// the desktop holds, content/ and the configuration, and answers with those words: it quotes, it lists, and it
// invents nothing. A question that nothing here answers is told so. The kinds of question it knows are a few English
// words each, below; to answer in another language, change those words and the replies.
//
// It needs no page, so a command line or a program can ask it too: answerer({ config, person, projects, notes }).
import { longDate, madeUp } from './content.js';

/** @typedef {import('./types.js').Config} Config */
/** @typedef {import('./types.js').Link} Link */
/** @typedef {import('./types.js').Note} Note */
/** @typedef {import('./types.js').Person} Person */
/** @typedef {import('./types.js').Project} Project */

/**
 * A piece of an answer: a sentence of the assistant's, the content's own words, or a list.
 * @typedef {string | { quote: string } | { list: string[] }} Block
 */

/**
 * @typedef {object} Answer
 * @property {Block[]} text
 * @property {Link[]} links Links from the content that answer the question.
 * @property {string[]} open Windows that say more, by id.
 * @property {boolean} known False when nothing on the desktop answers the question.
 * @property {boolean} suggest Whether questions to ask would help next.
 */

/**
 * What the desktop holds.
 * @typedef {object} Holdings
 * @property {Config} config
 * @property {Person} person
 * @property {Project[]} projects
 * @property {Note[]} notes
 */

/** Words that say nothing about what is asked. */
const STOP = new Set(
  `a about after again all also am an and any anything are as at be been but by can could did do does doing done
  each else ever for from get give got had has have having he her here hers him his how i if in into is it its just
  find kind know let like list look lot make me more most much my no not now of off ok okay on one only or other our out
  over please really said say see she should show so some something sort tell than thank that the their them then
  there these they thing things this those to too up us very want was we well were what when where which who whom
  whose why will with would yes you your yours`.split(/\s+/),
);

/**
 * The same word, whatever its ending: "projects" and "project", "ferries" and "ferry", "learned" and "learn". A
 * question and the content go through the same changes, so a word cut short still meets itself.
 * @param {string} word
 */
function stem(word) {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && /(ed|ing)$/.test(word))
    return word.slice(0, word.endsWith('ed') ? -2 : -3);
  if (word.length > 3 && /[^su]s$/.test(word) && !word.endsWith('is'))
    return word.slice(0, -1);
  return word;
}

/** The words of a text, in lower case and without accents. @param {string} text */
const wordsOf = (text) =>
  (
    text
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  ).filter((word) => word.length > 1);

/** The words of a text that say what it is about. @param {string} text */
const subjectOf = (text) =>
  new Set(
    wordsOf(text)
      .filter((word) => !STOP.has(word))
      .map(stem),
  );

/**
 * The kinds of question it knows, in the order that settles a tie. A word found is worth 2, a phrase 3.
 * @type {{ kind: string, words: Set<string>, phrases: string[] }[]}
 */
const KINDS =
  /** @type {{ kind: string, words: string[], phrases?: string[] }[]} */ ([
    {
      kind: 'self',
      words: ['assistant', 'bot', 'chatbot', 'robot', 'ai', 'gpt', 'chatgpt'],
      phrases: ['who are you', 'what are you', 'are you real', 'your name'],
    },
    {
      kind: 'real',
      words: ['real', 'fictional', 'fiction', 'fake', 'imaginary', 'invented'],
      phrases: ['made up'],
    },
    {
      kind: 'hello',
      words: ['hi', 'hello', 'hey', 'hiya', 'howdy', 'greeting', 'morning'],
    },
    { kind: 'thanks', words: ['thank', 'thanks', 'thx', 'cheers'] },
    {
      kind: 'help',
      words: ['help', 'topic', 'question', 'window', 'icon', 'menu'],
      phrases: ['what can you', 'what can i', 'what do you know'],
    },
    {
      kind: 'contact',
      words: [
        'contact',
        'email',
        'mail',
        'reach',
        'touch',
        'hire',
        'hiring',
        'social',
        'link',
        'phone',
        'call',
      ],
      phrases: ['get in touch', 'reach out'],
    },
    {
      kind: 'desktop',
      words: [
        'desktop',
        'site',
        'website',
        'page',
        'frutiger',
        'vista',
        'repository',
        'repo',
        'fork',
        'template',
        'source',
      ],
      phrases: [
        'this desktop',
        'this site',
        'this website',
        'this page',
        'made this',
        'built this',
        'make one',
        'my own',
        'like this',
        'make it yours',
        'how does this work',
        'source code',
      ],
    },
    {
      kind: 'projects',
      words: ['project', 'made', 'make', 'build', 'built', 'create', 'app'],
    },
    {
      kind: 'notes',
      words: [
        'note',
        'write',
        'wrote',
        'written',
        'writing',
        'blog',
        'post',
        'article',
        'essay',
        'read',
      ],
    },
    {
      kind: 'where',
      words: [
        'where',
        'live',
        'located',
        'location',
        'based',
        'town',
        'city',
        'country',
      ],
    },
    {
      kind: 'who',
      words: [
        'who',
        'about',
        'bio',
        'background',
        'introduce',
        'story',
        'profile',
        'yourself',
        'experience',
        'career',
        'job',
        'role',
        'profession',
      ],
    },
  ]).map(({ kind, words, phrases = [] }) => ({
    kind,
    words: new Set(words.map(stem)),
    phrases,
  }));

/** Words that ask for one end of a list. */
const NEWEST = new Set(
  ['newest', 'latest', 'recent', 'recently', 'last', 'new', 'current'].map(
    stem,
  ),
);
const OLDEST = new Set(['oldest', 'first', 'earliest'].map(stem));

/** The default name of the assistant, when its window is not in the configuration. */
const NAME = 'AskAnthony';

/**
 * @typedef {object} Passage A piece of the content that a question can be about.
 * @property {'person' | 'about' | 'project' | 'note' | 'link'} kind
 * @property {number} index Which entry of its kind.
 * @property {{ words: Set<string>, weight: number }[]} fields
 * @property {string} [title] Its title as the words of a question would have it, padded with spaces.
 */

/**
 * Answers questions about what the desktop holds.
 * @param {Holdings} holdings
 */
export function answerer({ config, person, projects, notes }) {
  const name =
    config.windows.find(({ id }) => id === 'ask')?.title.trim() || NAME;
  const first = person.name.trim().split(/\s+/)[0];
  /** @param {string} id */
  const titleOf = (id) =>
    config.windows.find((entry) => entry.id === id)?.title;
  /** @param {string[]} ids */
  const here = (ids) => ids.filter((id) => titleOf(id));
  const newestFirst = {
    projects: projects.toSorted((a, b) => b.year - a.year),
    notes: notes.toSorted((a, b) => b.date.localeCompare(a.date)),
  };

  const nameWords = subjectOf(person.name);
  // Its own name, as one word and as the words it is made of, unless they are the person's.
  const ownWords = new Set(
    [
      ...wordsOf(name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')),
      ...wordsOf(name.replace(/\s+/g, '')),
    ]
      .map(stem)
      .filter((word) => !nameWords.has(word)),
  );
  const siteWords = subjectOf(config.name);

  /** @type {Passage[]} */
  const passages = [
    {
      kind: 'person',
      index: 0,
      fields: [
        {
          words: subjectOf(`${person.role} ${person.place ?? ''}`),
          weight: 1,
        },
      ],
    },
    ...person.about.map((text, index) => ({
      kind: /** @type {const} */ ('about'),
      index,
      fields: [{ words: subjectOf(text), weight: 1 }],
    })),
    ...projects.map(({ title, year, tags, summary }, index) => ({
      kind: /** @type {const} */ ('project'),
      index,
      title: ` ${wordsOf(title).join(' ')} `,
      fields: [
        { words: subjectOf(title), weight: 3 },
        { words: subjectOf(tags.join(' ')), weight: 2 },
        { words: new Set([String(year)]), weight: 2 },
        { words: subjectOf(summary), weight: 1 },
      ],
    })),
    ...notes.map(({ title, text }, index) => ({
      kind: /** @type {const} */ ('note'),
      index,
      title: ` ${wordsOf(title).join(' ')} `,
      fields: [
        { words: subjectOf(title), weight: 3 },
        { words: subjectOf(text.join(' ')), weight: 1 },
      ],
    })),
    ...person.links.map(({ label }, index) => ({
      kind: /** @type {const} */ ('link'),
      index,
      fields: [{ words: subjectOf(label), weight: 1.5 }],
    })),
  ];
  /** In how many passages each word is. @type {Map<string, number>} */
  const spread = new Map();
  for (const { fields } of passages)
    for (const word of new Set(fields.flatMap(({ words }) => [...words])))
      spread.set(word, (spread.get(word) ?? 0) + 1);
  /** How much a word says: the fewer passages have it, the more. @param {string} word */
  const worth = (word) =>
    Math.log(1 + passages.length / (spread.get(word) ?? Infinity));
  /** Words that tell the kind of question; as a subject they count half. */
  const asking = new Set([
    ...KINDS.flatMap(({ words }) => [...words]),
    ...NEWEST,
    ...OLDEST,
  ]);
  /** Words that are never the subject: names, and which end of a list. */
  const naming = new Set([
    ...nameWords,
    ...ownWords,
    ...siteWords,
    ...NEWEST,
    ...OLDEST,
  ]);

  /**
   * @param {Block[]} text
   * @param {Partial<Answer>} [rest]
   * @returns {Answer}
   */
  const reply = (text, rest = {}) => ({
    text,
    links: [],
    open: [],
    known: true,
    suggest: false,
    ...rest,
  });
  const fiction = person.fictional ? [madeUp(person)] : [];
  /** A description that goes on after a colon: "A desktop" becomes "a desktop", and it ends with a stop. @param {string} text */
  const sentence = (text) => {
    const trimmed = text
      .trim()
      .replace(/^(A|An|The) /, (word) => word.toLowerCase());
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  };
  const topics = `Ask about ${first}, the projects, the notes, or this desktop.`;
  /** @param {Project} project */
  const projectLine = ({ title, year, summary }) =>
    `${title} (${year}): ${summary}`;
  /** @param {Note} note */
  const noteLine = ({ title, date }) =>
    `${title} (${longDate(date, config.lang)})`;
  /** @param {Project} project */
  const projectLinks = ({ title, href }) =>
    href ? [{ label: title, href }] : [];

  const who = () =>
    reply(
      [
        ...fiction,
        [person.name, person.role, person.place].filter(Boolean).join(' · '),
        { quote: person.about[0] },
      ],
      { open: here(['about']) },
    );

  /** @type {Record<string, (end: 'newest' | 'oldest' | null) => Answer>} */
  const KNOWN = {
    self: () =>
      reply([
        `I am ${name}, the assistant on this desktop. I look for the words of your question in what its windows hold, and answer with what I find there; when they hold nothing on it, I say so.`,
      ]),
    real: () =>
      reply(
        person.fictional
          ? [madeUp(person)]
          : [`${person.name} is not made up.`],
        { open: here(['about']) },
      ),
    hello: () => reply([`Hello. ${topics}`], { suggest: true }),
    thanks: () => reply(['You are welcome.']),
    help: () =>
      reply(
        [
          `Ask about ${first}, the projects, the notes, how to get in touch, or this desktop.`,
          `The windows here: ${config.windows.map(({ title }) => title).join(', ')}.`,
        ],
        { suggest: true },
      ),
    contact: () =>
      person.links.length
        ? reply([`You can find ${first} here:`], {
            links: person.links,
            open: here(['about']),
          })
        : reply([`There are no links for ${first} on this desktop.`], {
            open: here(['about']),
          }),
    where: () =>
      person.place
        ? reply([`${person.name} is in ${person.place}.`], {
            open: here(['about']),
          })
        : reply([`The windows on this desktop don't say where ${first} is.`], {
            open: here(['about']),
            known: false,
            suggest: true,
          }),
    desktop: () => {
      const make = titleOf('make-it-yours');
      return reply(
        [
          `This is ${config.name}: ${sentence(config.description)}`,
          `It belongs to ${person.name}${person.fictional ? ', who is made up' : ''}.`,
          ...(make ? [`${make} explains how to make one of your own.`] : []),
        ],
        {
          links: config.repository
            ? [{ label: 'Source code', href: config.repository }]
            : [],
          open: here(['make-it-yours', 'welcome']),
        },
      );
    },
    projects: (end) => {
      const list = newestFirst.projects;
      if (end) {
        const project = end === 'newest' ? list[0] : list[list.length - 1];
        return reply(
          [
            `${first}'s ${end} project: ${project.title} (${project.year}).`,
            project.summary,
          ],
          { links: projectLinks(project), open: here(['projects']) },
        );
      }
      return reply(
        [`${first}'s projects, newest first:`, { list: list.map(projectLine) }],
        { open: here(['projects']) },
      );
    },
    notes: (end) => {
      const list = newestFirst.notes;
      if (end) {
        const note = end === 'newest' ? list[0] : list[list.length - 1];
        return reply(
          [
            `${first}'s ${end} note: ${noteLine(note)}.`,
            ...note.text.map((quote) => ({ quote })),
          ],
          { open: here(['notes']) },
        );
      }
      return reply(
        [`${first}'s notes, newest first:`, { list: list.map(noteLine) }],
        { open: here(['notes']) },
      );
    },
    who,
  };

  const unknown = () =>
    reply(["I can't find that in what this desktop holds.", topics], {
      known: false,
      suggest: true,
    });

  /**
   * The answer from the passages that matched best, and from one of another kind that matched nearly as well. How
   * near is told by the words they share with the question, not by a whole title.
   * @param {{ passage: Passage, score: number, shared: number }[]} ranked Best first.
   */
  function fromPassages(ranked) {
    const [best] = ranked;
    const { kind, index } = best.passage;
    const near = (
      /** @type {Passage['kind']} */ of,
      /** @type {number} */ share,
    ) =>
      ranked.filter(
        ({ passage, shared }) =>
          passage.kind === of && shared >= best.shared * share,
      );
    if (kind === 'person') return who();
    if (kind === 'about')
      return reply(
        [
          `From ${titleOf('about') ?? 'About'}:`,
          { quote: person.about[index] },
        ],
        { open: here(['about']) },
      );
    if (kind === 'link') {
      const link = person.links[index];
      return reply([`${first} gives this link:`], {
        links: [link],
        open: here(['about']),
      });
    }
    const other = kind === 'project' ? 'note' : 'project';
    const also = near(other, 0.5).find(({ shared }) => shared >= 1.5);
    const alsoLine = also
      ? [
          `Also in ${titleOf(other === 'note' ? 'notes' : 'projects') ?? 'another window'}: ${(other === 'note' ? notes : projects)[also.passage.index].title}.`,
        ]
      : [];
    const alsoOpen = also ? [other === 'note' ? 'notes' : 'projects'] : [];
    if (kind === 'project') {
      const found = near('project', 0.75).map(
        ({ passage }) => projects[passage.index],
      );
      if (found.length > 1)
        return reply(
          [
            'Projects that match:',
            { list: found.map(projectLine) },
            ...alsoLine,
          ],
          { open: here(['projects', ...alsoOpen]) },
        );
      const project = projects[index];
      return reply(
        [
          `${project.title} (${project.year}): ${project.summary}`,
          ...(project.tags.length ? [`Tags: ${project.tags.join(', ')}.`] : []),
          ...alsoLine,
        ],
        {
          links: projectLinks(project),
          open: here(['projects', ...alsoOpen]),
        },
      );
    }
    const found = near('note', 0.75).map(({ passage }) => notes[passage.index]);
    if (found.length > 1)
      return reply(
        ['Notes that match:', { list: found.map(noteLine) }, ...alsoLine],
        { open: here(['notes', ...alsoOpen]) },
      );
    const note = notes[index];
    return reply(
      [
        `${noteLine(note)}:`,
        ...note.text.map((quote) => ({ quote })),
        ...alsoLine,
      ],
      { open: here(['notes', ...alsoOpen]) },
    );
  }

  /** @param {string} question */
  function answer(question) {
    const text = String(question).slice(0, 500);
    const words = wordsOf(text);
    if (!words.length) return text.trim() ? unknown() : KNOWN.help(null);
    const said = ` ${words.join(' ')} `;
    const stems = new Set(words.map(stem));

    // Which kind of question it is.
    let kind = '';
    let best = 0;
    let named = 0;
    for (const word of stems) if (nameWords.has(word)) named += 1;
    for (const { kind: name, words: told, phrases } of KINDS) {
      let score = 0;
      for (const word of stems) if (told.has(word)) score += 2;
      for (const phrase of phrases)
        if (said.includes(` ${phrase} `)) score += 3;
      if (name === 'who') score += named;
      if (name === 'self')
        for (const word of stems) if (ownWords.has(word)) score += 2;
      if (name === 'desktop')
        for (const word of stems) if (siteWords.has(word)) score += 2;
      if (score > best) {
        best = score;
        kind = name;
      }
    }

    // Which passages it is about.
    const subject = [...subjectOf(text)].filter((word) => !naming.has(word));
    const ranked = passages
      .map((passage) => {
        const shared = subject.reduce(
          (sum, word) =>
            sum +
            Math.max(
              0,
              ...passage.fields
                .filter(({ words: held }) => held.has(word))
                .map(
                  ({ weight }) =>
                    worth(word) * weight * (asking.has(word) ? 0.5 : 1),
                ),
            ),
          0,
        );
        // A whole title, word for word, says which one more than any single word of it.
        const whole =
          passage.title?.trim() && said.includes(passage.title) ? 4 : 0;
        return { passage, shared, score: shared + whole };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score);

    if (ranked.length && ranked[0].score >= 1.5 && ranked[0].score >= best)
      return kind === 'where' && ranked[0].passage.kind === 'person'
        ? KNOWN.where(null)
        : fromPassages(ranked);
    if (!kind) return unknown();
    // Asked about someone or something this desktop does not know, such as "who is Sam?" or "what is Mira's
    // favourite colour?": better unknown than an answer about something else.
    const strange = subject.some(
      (word) => !spread.has(word) && !asking.has(word),
    );
    if (kind === 'who' && strange) return unknown();
    const end = [...stems].some((word) => NEWEST.has(word))
      ? 'newest'
      : [...stems].some((word) => OLDEST.has(word))
        ? 'oldest'
        : null;
    return KNOWN[kind](end);
  }

  return {
    name,
    /** The first thing it says. */
    greeting: reply(
      [
        `Hello, I am ${name}. I answer questions about ${person.name}${person.fictional ? ', who is made up,' : ''} and about this desktop, from what its windows hold.`,
      ],
      { suggest: true },
    ),
    /** Questions it answers well, to start from. */
    suggestions: [
      `Who is ${first}?`,
      `What has ${first} made?`,
      `What has ${first} written?`,
      'How can I get in touch?',
      'How do I make a desktop like this?',
    ],
    answer,
  };
}
