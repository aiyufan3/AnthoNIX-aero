// The assistant's own answers, for when no language model is at hand. It looks for the words of a question in what
// the desktop holds, content/ and the configuration, and answers with those words: it quotes and lists, and invents
// nothing. When it is not sure, it says it cannot find the answer rather than guess: a question with a word that
// nothing here holds, such as a name it does not know, is told so. The kinds of question it knows are a few English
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
 * A piece of an answer: a sentence, the assistant's own, which may hold the content's words, such as a title or a
 * summary; a quotation of the content; or a list.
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

/** Words that say nothing about what is asked: they find nothing, and they are never a subject it does not know. */
const STOP = new Set(
  `a about above actually after again against all almost also am an and any anybody anyone anything are around as ask
  asked asking at away back basically be because been before being below best between both briefly but by can could
  currently describe detail details did do does doing done during each either else enough even ever every everybody
  everyone everything exactly explain few find for from further get gets getting give given go going good got great
  had has have having he her here hers herself him himself his how however i if in info information instead into is
  it its itself just kind kindly know lately least let like likely little lot lots many may maybe me mention might
  mine more most much must my myself near need next nice no nor not now of off often ok okay on once one only or
  other others our ours out over please possibly quite rather really right said same say says see seem she should
  show since so some somebody someone something sometimes soon sort still such sure take talk tell than that the
  their theirs them themselves then there these they thing things think this those though through to too toward
  towards try under until up upon us very want was way ways we well were what whatever when where whether which while
  who whom whose why will with within without would yes yet you your yours yourself actual brief cool days fun
  important interesting overview people person quick short special summarise summarize summary unique use used uses
  using keep keeps kept put puts run runs running start starts started stop stops come comes came become became seem
  seems`.split(/\s+/),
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

/** Every word of a text, in lower case and without accents, one letter long or more. @param {string} text */
const tokensOf = (text) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** The words of a text, without those of one letter. @param {string} text */
const wordsOf = (text) => tokensOf(text).filter((word) => word.length > 1);

/** The words of a text that say what it is about. @param {string} text */
const subjectOf = (text) =>
  new Set(
    wordsOf(text)
      .filter((word) => !STOP.has(word))
      .map(stem)
      .filter((word) => !STOP.has(word)),
  );

/**
 * Whether two words are one slip of a key apart: a letter more or less, or two side by side swapped. A letter
 * changed is not a slip here: "react" is a word of its own, not "reach" mistyped.
 * @param {string} a
 * @param {string} b
 */
function slip(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const rest = (/** @type {number} */ x, /** @type {number} */ y) =>
    a.slice(x) === b.slice(y);
  return (
    rest(i + 1, i) ||
    rest(i, i + 1) ||
    (a.length === b.length &&
      a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      rest(i + 2, i + 2))
  );
}

/** The kinds of question it knows. A word found is worth 2, a phrase 3. */
const KINDS =
  /** @type {{ kind: string, words: string[], phrases?: string[] }[]} */ ([
    {
      kind: 'self',
      words: ['assistant', 'bot', 'robot'],
      phrases: [
        'who are you',
        'what are you',
        'are you real',
        'are you human',
        'are you an ai',
        'are you a bot',
        'are you a robot',
        'are you a chatbot',
        'your name',
        'what do you do',
        'talking to',
        'which model',
        'what model',
        'language model',
      ],
    },
    {
      kind: 'real',
      words: [
        'real',
        'fictional',
        'fiction',
        'fake',
        'imaginary',
        'invented',
        'exist',
        'true',
        'genuine',
      ],
      phrases: ['made up'],
    },
    {
      kind: 'hello',
      words: ['hi', 'hello', 'hey', 'hiya', 'howdy', 'greetings'],
      phrases: ['good morning', 'good afternoon', 'good evening'],
    },
    { kind: 'thanks', words: ['thank', 'thanks', 'thx', 'cheers'] },
    {
      kind: 'help',
      words: ['help', 'topic', 'question', 'window', 'icon', 'menu'],
      phrases: [
        'what can you',
        'what can i',
        'what can i do',
        'what do you know',
      ],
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
        'available',
        'availability',
        'social',
        'link',
      ],
      phrases: ['get in touch', 'reach out', 'open to work', 'contact details'],
    },
    {
      kind: 'projects',
      words: [
        'project',
        'made',
        'make',
        'build',
        'built',
        'create',
        'created',
        'app',
        'work',
      ],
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
        'licence',
        'license',
        'framework',
        'javascript',
        'css',
        'html',
        'dependency',
        'github',
      ],
      phrases: [
        'make one',
        'my own',
        'like this',
        'make it yours',
        'how does this work',
        'source code',
        'built with',
        'made with',
        'written in',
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
        'bio',
        'biography',
        'background',
        'introduce',
        'introduction',
        'story',
        'profile',
        'yourself',
        'experience',
        'career',
        'job',
        'role',
        'profession',
        'occupation',
      ],
      phrases: ['job title', 'for a living'],
    },
  ]).map(({ kind, words, phrases = [] }) => ({
    kind,
    words: new Set(words.map(stem)),
    phrases,
  }));

/** What a visitor asks, before a greeting or thanks: a tie goes to the first. */
const ASKED = [
  'help',
  'contact',
  'projects',
  'notes',
  'desktop',
  'where',
  'who',
];
/** What is only said to it, when nothing is asked. */
const SAID = ['self', 'hello', 'thanks'];

/** Words that ask for one end of a list. */
const NEWEST = new Set(
  [
    'newest',
    'latest',
    'recent',
    'recently',
    'last',
    'new',
    'current',
    'currently',
    'lately',
  ].map(stem),
);
const OLDEST = new Set(['oldest', 'first', 'earliest'].map(stem));

/** Words that point at this desktop, or a part of it, when no one and nothing on it is named. */
const POINTING =
  /(?:^| )(?:this|these|here|it|the (?:icons?|wallpaper|logo|startup|windows?|desktop|site|page))(?= |$)/;

/** The default name of the assistant, when its window is not in the configuration. */
const NAME = 'AskAnthony';

/**
 * @typedef {object} Passage A piece of the content that a question can be about.
 * @property {'person' | 'about' | 'project' | 'note' | 'link'} kind
 * @property {number} index Which entry of its kind.
 * @property {{ words: Set<string>, weight: number }[]} fields The first is its title or name, when it has one.
 * @property {string} [title] Its title as the words of a question would have it, padded with spaces.
 */

/**
 * @typedef {object} Match
 * @property {Passage} passage
 * @property {number} shared How much the words it shares with the question say.
 * @property {number} score That, and more for its whole title.
 * @property {boolean} subject Whether a word it shares is more than a word that tells a kind of question.
 * @property {boolean} named Whether the question has its title, or a word of it.
 * @property {boolean} strong Whether a word it shares is in its title, tags, year or link, not only in its text.
 * @property {Set<string>} words The words of the question it holds.
 */

/**
 * Answers questions about what the desktop holds.
 * @param {Holdings} holdings
 */
export function answerer({ config, person, projects, notes }) {
  const people = Array.isArray(person.about) ? person.about : [];
  const links = Array.isArray(person.links) ? person.links : [];
  const made = Array.isArray(projects) ? projects : [];
  const written = Array.isArray(notes) ? notes : [];
  const windows = Array.isArray(config.windows) ? config.windows : [];

  const name = windows.find(({ id }) => id === 'ask')?.title.trim() || NAME;
  const who = person.name.trim();
  /** @param {string} id */
  const titleOf = (id) => windows.find((entry) => entry.id === id)?.title;
  /** @param {string[]} ids */
  const here = (ids) => ids.filter((id) => titleOf(id));
  const newestFirst = {
    projects: made.toSorted((a, b) => b.year - a.year),
    notes: written.toSorted((a, b) => b.date.localeCompare(a.date)),
  };

  const kindWords = new Set(KINDS.flatMap(({ words }) => [...words]));
  const nameWords = subjectOf(who);
  // Its own name, as one word and as the words it is made of, unless they are ordinary words or the person's.
  const ownWords = new Set(
    [
      ...wordsOf(name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')),
      ...wordsOf(name.replace(/\s+/g, '')),
    ]
      .filter((word) => !STOP.has(word))
      .map(stem)
      .filter((word) => !nameWords.has(word) && !kindWords.has(word)),
  );
  const siteWords = new Set(
    [...subjectOf(config.name)].filter((word) => !kindWords.has(word)),
  );

  /** @param {string} title */
  const padded = (title) => ` ${tokensOf(title).join(' ')} `;
  /** @type {Passage[]} */
  const passages = [
    {
      kind: 'person',
      index: 0,
      fields: [
        {
          words: subjectOf(`${person.role} ${person.place ?? ''}`),
          weight: 1.5,
        },
      ],
    },
    ...people.map((text, index) => ({
      kind: /** @type {const} */ ('about'),
      index,
      fields: [{ words: subjectOf(text), weight: 1 }],
    })),
    ...made.map(({ title, year, tags, summary }, index) => ({
      kind: /** @type {const} */ ('project'),
      index,
      title: padded(title),
      fields: [
        { words: subjectOf(title), weight: 3 },
        { words: subjectOf(tags.join(' ')), weight: 2 },
        { words: new Set([String(year)]), weight: 2 },
        { words: subjectOf(summary), weight: 1 },
      ],
    })),
    ...written.map(({ title, date, text }, index) => ({
      kind: /** @type {const} */ ('note'),
      index,
      title: padded(title),
      fields: [
        { words: subjectOf(title), weight: 3 },
        { words: new Set([date.slice(0, 4)]), weight: 2 },
        { words: subjectOf(text.join(' ')), weight: 1 },
      ],
    })),
    ...links.map(({ label }, index) => ({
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
  /** Every word it knows: what the content holds, what tells a kind of question, and names. */
  const known = new Set([
    ...spread.keys(),
    ...kindWords,
    ...nameWords,
    ...ownWords,
    ...siteWords,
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
  /** Copies, so that what a program does with an answer never reaches the content. @param {Link[]} list */
  const copies = (list) => list.map(({ label, href }) => ({ label, href }));
  const fiction = person.fictional ? [madeUp(person)] : [];
  const topics = `Ask about ${who}, the projects, the notes, or this desktop.`;
  /** @param {Project} project */
  const projectLine = ({ title, year, summary }) =>
    `${title} (${year}): ${summary}`;
  /** @param {Note} note */
  const noteLine = ({ title, date }) =>
    `${title} (${longDate(date, config.lang)})`;
  /** @param {Project} project */
  const projectLinks = ({ title, href }) =>
    href ? [{ label: title, href }] : [];
  /** A description that goes on after a colon: "A desktop" becomes "a desktop", and it ends with a stop. @param {string} text */
  const sentence = (text) => {
    const trimmed = text
      .trim()
      .replace(/^(A|An|The) /, (word) => word.toLowerCase());
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  };

  const unknown = () =>
    reply(["I can't find that in what this desktop holds.", topics], {
      known: false,
      suggest: true,
    });

  /** @type {Record<string, (end: 'newest' | 'oldest' | null) => Answer>} */
  const KNOWN = {
    self: () =>
      reply([
        `I am ${name}, the assistant on this desktop. I look for the words of your question in what its windows hold, and answer with what I find there; when they hold nothing on it, I say so.`,
      ]),
    real: () =>
      reply(person.fictional ? [madeUp(person)] : [`${who} is not made up.`], {
        open: here(['about']),
      }),
    hello: () => reply([`Hello. ${topics}`], { suggest: true }),
    thanks: () => reply(['You are welcome.']),
    help: () =>
      reply(
        [
          `Ask about ${who}, the projects, the notes, how to get in touch, or this desktop.`,
          `The windows here: ${windows.map(({ title }) => title).join(', ')}.`,
        ],
        { suggest: true },
      ),
    contact: () =>
      links.length
        ? reply([`You can find ${who} here:`], {
            links: copies(links),
            open: here(['about']),
          })
        : reply([`There are no links for ${who} on this desktop.`], {
            open: here(['about']),
          }),
    where: () =>
      person.place
        ? reply([`${who} is in ${person.place}.`], { open: here(['about']) })
        : reply([`The windows on this desktop don't say where ${who} is.`], {
            open: here(['about']),
            known: false,
            suggest: true,
          }),
    desktop: () => {
      const make = titleOf('make-it-yours');
      return reply(
        [
          `This is ${config.name}: ${sentence(config.description)}`,
          `It belongs to ${who}${person.fictional ? ', who is made up' : ''}.`,
          ...(make ? [`${make} explains how to make one of your own.`] : []),
          ...(config.repository
            ? ['Its source code, and the terms it comes under:']
            : []),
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
      if (!list.length)
        return reply([`There are no projects on this desktop.`], {
          known: false,
          suggest: true,
        });
      if (end) {
        const { year } = end === 'newest' ? list[0] : list[list.length - 1];
        const those = list.filter((project) => project.year === year);
        if (those.length > 1)
          return reply(
            [
              `${who}'s ${end} projects, from ${year}:`,
              { list: those.map(projectLine) },
            ],
            { open: here(['projects']) },
          );
        const [project] = those;
        return reply(
          [
            `${who}'s ${end} project: ${project.title} (${project.year}).`,
            project.summary,
          ],
          { links: projectLinks(project), open: here(['projects']) },
        );
      }
      return reply(
        [`${who}'s projects, newest first:`, { list: list.map(projectLine) }],
        { open: here(['projects']) },
      );
    },
    notes: (end) => {
      const list = newestFirst.notes;
      if (!list.length)
        return reply([`There are no notes on this desktop.`], {
          known: false,
          suggest: true,
        });
      if (end) {
        const { date } = end === 'newest' ? list[0] : list[list.length - 1];
        const those = list.filter((note) => note.date === date);
        if (those.length > 1)
          return reply(
            [
              `${who}'s ${end} notes, from ${longDate(date, config.lang)}:`,
              { list: those.map(({ title }) => title) },
            ],
            { open: here(['notes']) },
          );
        const [note] = those;
        return reply(
          [
            `${who}'s ${end} note: ${noteLine(note)}.`,
            ...note.text.map((quote) => ({ quote })),
          ],
          { open: here(['notes']) },
        );
      }
      return reply(
        [`${who}'s notes, newest first:`, { list: list.map(noteLine) }],
        { open: here(['notes']) },
      );
    },
    who: () =>
      reply(
        [
          ...fiction,
          [who, person.role, person.place].filter(Boolean).join(' · '),
          ...(people.length ? [{ quote: people[0] }] : []),
        ],
        { open: here(['about']) },
      ),
  };

  /**
   * Whether a project or a note that the question names is made up, or the person.
   * @param {Match[]} ranked
   */
  function real(ranked) {
    const found = ranked.find(
      ({ named, passage }) =>
        named && (passage.kind === 'project' || passage.kind === 'note'),
    );
    if (!found) return KNOWN.real(null);
    const project = found.passage.kind === 'project';
    const { title } = (project ? made : written)[found.passage.index];
    return reply(
      [
        person.fictional
          ? `${title} is made up, like ${who}.`
          : `${title} is not made up.`,
      ],
      { open: here([project ? 'projects' : 'notes']) },
    );
  }

  /**
   * The answer from the passages that matched best, and from one of another kind that matched nearly as well. How
   * near is told by the words they share with the question, not by a whole title.
   * @param {Match[]} ranked Best first.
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
    if (kind === 'person') return KNOWN.who(null);
    if (kind === 'about')
      return reply(
        [
          titleOf('about') ? `From ${titleOf('about')}:` : `${who} writes:`,
          { quote: people[index] },
        ],
        { open: here(['about']) },
      );
    if (kind === 'link')
      return reply([`${who} gives this link:`], {
        links: copies([links[index]]),
        open: here(['about']),
      });
    const other = kind === 'project' ? 'note' : 'project';
    const also = near(other, 0.5).find(({ shared }) => shared >= 1.5);
    const alsoLine = also
      ? [
          `Also in ${titleOf(other === 'note' ? 'notes' : 'projects') ?? 'another window'}: ${(other === 'note' ? written : made)[also.passage.index].title}.`,
        ]
      : [];
    const alsoOpen = also ? [other === 'note' ? 'notes' : 'projects'] : [];
    if (kind === 'project') {
      const found = near('project', 0.75).map(
        ({ passage }) => made[passage.index],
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
      const project = made[index];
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
    const found = near('note', 0.75).map(
      ({ passage }) => written[passage.index],
    );
    if (found.length > 1)
      return reply(
        ['Notes that match:', { list: found.map(noteLine) }, ...alsoLine],
        { open: here(['notes', ...alsoOpen]) },
      );
    const note = written[index];
    return reply(
      [
        `${noteLine(note)}:`,
        ...note.text.map((quote) => ({ quote })),
        ...alsoLine,
      ],
      { open: here(['notes', ...alsoOpen]) },
    );
  }

  /**
   * How well each passage matches a question, best first.
   * @param {string[]} subject
   * @param {string} said
   * @returns {Match[]}
   */
  function rank(subject, said) {
    return passages
      .map((passage) => {
        let shared = 0;
        let own = false;
        let strong = false;
        let named = false;
        const held = new Set();
        for (const word of subject) {
          const fields = passage.fields.filter(({ words }) => words.has(word));
          if (!fields.length) continue;
          held.add(word);
          const weight = Math.max(...fields.map((field) => field.weight));
          shared += worth(word) * weight * (kindWords.has(word) ? 0.5 : 1);
          if (!kindWords.has(word)) own = true;
          if (weight > 1) strong = true;
          if (passage.title && passage.fields[0].words.has(word)) named = true;
        }
        // A whole title, word for word, says which one more than any single word of it; not a title of words that
        // only tell a kind of question, such as "About" or "Notes".
        const whole = Boolean(
          passage.title &&
          [...passage.fields[0].words].some((word) => !kindWords.has(word)) &&
          said.includes(passage.title),
        );
        return {
          passage,
          shared,
          score: shared + (whole ? 4 : 0),
          subject: own,
          named: named || whole,
          strong: strong || whole,
          words: held,
        };
      })
      .filter(({ shared, named }) => shared > 0 || named)
      .sort((a, b) => b.score - a.score);
  }

  /** @param {unknown} question */
  function answer(question) {
    /** @type {string} */
    let text;
    try {
      text = String(question).slice(0, 500);
    } catch {
      return unknown();
    }
    // A word of five letters or more that it does not know, one slip of a key from one word it does, is that word:
    // "projcts", "tidewach", "emial".
    const tokens = tokensOf(text).map((token) => {
      const base = stem(token);
      if (base.length < 5 || STOP.has(token) || known.has(base)) return token;
      const near = [...known].filter((word) => slip(base, word));
      return near.length === 1 ? near[0] : token;
    });
    const words = tokens.filter((word) => word.length > 1);
    if (!words.length) return text.trim() ? unknown() : KNOWN.help(null);
    const said = ` ${tokens.join(' ')} `;
    const stems = new Set(words.map(stem));
    const named = [...stems].some((word) => nameWords.has(word));

    // Which kinds of question it is; a word of the person's name tells none.
    /** @type {Map<string, number>} */
    const score = new Map();
    /** @type {Set<string>} */
    const phrased = new Set();
    /** Words a phrase has told the kind by, such as "living" in "for a living": no subject of their own. */
    const covered = new Set();
    for (const { kind, words: told, phrases } of KINDS) {
      let found = 0;
      for (const word of stems)
        if (told.has(word) && !nameWords.has(word)) found += 2;
      for (const phrase of phrases)
        if (said.includes(` ${phrase} `)) {
          found += 3;
          phrased.add(kind);
          for (const word of wordsOf(phrase)) covered.add(stem(word));
        }
      score.set(kind, found);
    }
    for (const word of stems)
      if (siteWords.has(word))
        score.set('desktop', (score.get('desktop') ?? 0) + 2);
    if (named) score.set('who', (score.get('who') ?? 0) + 1);

    // What it is about.
    const subject = [...subjectOf(tokens.join(' '))].filter(
      (word) => !naming.has(word) && !covered.has(word),
    );
    const strange = subject.filter(
      (word) => !spread.has(word) && !kindWords.has(word),
    );
    const ranked = rank(subject, said);
    // Named by a title of its own words; a title of words that tell a kind of question, such as "Contact", names
    // nothing.
    const titled = ranked.some((match) => match.named && match.subject);
    // "Is this open source?", "who wrote this software?": with no one and nothing of the content named, this is the
    // desktop itself.
    const pointing = POINTING.test(said) && !named && !titled;
    if (pointing) score.set('desktop', (score.get('desktop') ?? 0) + 4);

    /** @param {string[]} kinds */
    const bestOf = (kinds) =>
      kinds.reduce(
        (best, kind) =>
          (score.get(kind) ?? 0) > (score.get(best) ?? 0) ? kind : best,
        kinds[0],
      );
    const asked = bestOf(ASKED);
    const kind = (score.get(asked) ?? 0) > 0 ? asked : '';
    const greeting = bestOf(SAID);

    // Asked who it is, or said to it by its name: it tells who it is, and no more. "What is Anthony's email?" asks
    // for something it does not hold.
    if (phrased.has('self')) return KNOWN.self(null);
    if ([...stems].some((word) => ownWords.has(word)) && !named)
      return !kind || kind === 'who' || kind === 'help'
        ? KNOWN.self(null)
        : unknown();

    // A word it does not hold, such as a name or "salary": better unknown than an answer about something else. A
    // greeting or thanks may have one, as "thanks, mate" does.
    if (strange.length) {
      // Pointing at the desktop, the question is about the desktop, in words of its own: "who wrote this software?",
      // "is this a real portfolio?".
      if (pointing && score.get('real')) return real(ranked);
      if (pointing && kind === 'desktop') return KNOWN.desktop(null);
      const only =
        !kind && !score.get('real') && (score.get(greeting) ?? 0) > 0;
      return only && strange.length === 1 ? KNOWN[greeting](null) : unknown();
    }
    if (score.get('real')) return real(ranked);
    if (!kind)
      return (score.get(greeting) ?? 0) > 0
        ? KNOWN[greeting](null)
        : fromAny(ranked, 0, pointing, subject);

    const end = [...stems].some((word) => NEWEST.has(word))
      ? 'newest'
      : [...stems].some((word) => OLDEST.has(word))
        ? 'oldest'
        : null;
    const subjects = ranked.filter((match) => match.subject);

    // Asked about projects or notes, it looks among those alone: "what projects use Swift?". Something it holds
    // elsewhere is not among them, and it says so.
    if (kind === 'projects' || kind === 'notes') {
      const of = kind === 'projects' ? 'project' : 'note';
      const theirs = subjects.filter(({ passage }) => passage.kind === of);
      if (theirs.length) return whole(theirs, subject);
      return subjects.length ? unknown() : KNOWN[kind](end);
    }
    // A project or a note named by its title is what the question is about, whatever else its words tell:
    // "tell me about Kite Mail" is not about mail.
    if (titled) return fromAny(subjects, 0, false, subject);
    // Asked how to reach the person, a link it names is the answer: "what is Mira's email?".
    if (kind === 'contact') {
      const labelled = ranked.filter(({ passage }) => passage.kind === 'link');
      return labelled.length
        ? reply([`${who} gives this link:`], {
            links: copies(labelled.map(({ passage }) => links[passage.index])),
            open: here(['about']),
          })
        : KNOWN.contact(null);
    }
    // "Where is Saltmere?": the place is the person's, and the answer says where they are.
    if (kind === 'where' && subjects[0]?.passage.kind === 'person')
      return KNOWN.where(null);
    // A word the content holds says more than "who": "who is Mira's cat?".
    const found = fromAny(
      subjects,
      kind === 'who' ? 0 : (score.get(kind) ?? 0),
      pointing,
      subject,
    );
    return found.known ? found : KNOWN[kind](end);
  }

  /**
   * The answer from the passages, if they hold every word of the question that the content could: "what's the
   * weather in Saltmere?" finds the town, not the weather, and is not answered with the person.
   * @param {Match[]} ranked Best first.
   * @param {string[]} subject
   */
  function whole(ranked, subject) {
    const [top] = ranked;
    const group =
      top.passage.kind === 'project' || top.passage.kind === 'note'
        ? ranked.filter(
            ({ passage, shared }) =>
              passage.kind === top.passage.kind && shared >= top.shared * 0.75,
          )
        : [top];
    const held = new Set(group.flatMap((match) => [...match.words]));
    return subject.every((word) => kindWords.has(word) || held.has(word))
      ? fromPassages(ranked)
      : unknown();
  }

  /**
   * The answer from a passage, when one matches better than the kind of question does; or unknown. A question that
   * points at the desktop, naming nothing on it, is about the desktop, whatever words it shares with the content.
   * @param {Match[]} ranked
   * @param {number} beat
   * @param {boolean} pointing
   * @param {string[]} subject
   */
  function fromAny(ranked, beat, pointing, subject) {
    const theirs = pointing ? [] : ranked.filter((match) => match.subject);
    const [top] = theirs;
    if (!top || top.score < 1.5 || top.score < beat) return unknown();
    return whole(theirs, subject);
  }

  return {
    name,
    /** The first thing it says. */
    greeting: reply(
      [
        `Hello, I am ${name}. I answer questions about ${who}${person.fictional ? ', who is made up,' : ''} and about this desktop, from what its windows hold.`,
      ],
      { suggest: true },
    ),
    /** Questions it answers well, to start from. */
    suggestions: [
      `Who is ${who}?`,
      `What has ${who} made?`,
      `What has ${who} written?`,
      'How can I get in touch?',
      'How do I make a desktop like this?',
    ],
    answer,
  };
}
