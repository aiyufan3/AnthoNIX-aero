// A command line, as the desktops of that time had one: type a command and press Enter. It opens windows, reads
// what they hold as plain text, and tells the date and the time; a way in for anyone who would rather type, and
// for programs that read text. Up and Down bring back earlier commands; Escape clears the line, and on an empty
// line closes the window.
import notes from '../content/notes.js';
import person from '../content/person.js';
import projects from '../content/projects.js';
import { answerer } from '../src/answers.js';
import { el } from '../src/dom.js';

/** The most lines it keeps; older ones go. */
const KEEP = 400;

const HELP = [
  'Commands:',
  '  help            this list',
  '  dir             the windows on this desktop',
  '  start <window>  open a window, by its name or its title',
  '  type <what>     read about, projects or notes as text',
  '  ask <question>  ask about what this desktop holds',
  '  whoami          whose desktop this is',
  '  date, time      today, and the time now',
  '  echo <words>    say the words back',
  '  cls             clear the screen',
  '  exit            close this window',
];

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host, { config, open, close }) {
  const { lang } = config;
  host.classList.add('shell');
  const log = el('div', {
    class: 'shell-log',
    role: 'log',
    'aria-label': 'Output',
  });
  const prompt = `C:\\Users\\${person.name.trim().split(/\s+/)[0]}>`;
  const input = el('input', {
    class: 'shell-input',
    type: 'text',
    'aria-label': 'Command',
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'send',
  });
  host.append(
    log,
    el(
      'label',
      { class: 'shell-line' },
      el('span', { class: 'shell-prompt' }, prompt),
      input,
    ),
  );

  /** @param {...string} lines */
  const say = (...lines) => {
    log.append(...lines.map((text) => el('p', {}, text)));
    while (log.childElementCount > KEEP) log.firstElementChild?.remove();
    host.scrollTop = host.scrollHeight;
  };
  const asker = answerer({ config, person, projects, notes });
  /** An answer as lines of text. @param {import('../src/answers.js').Answer} answer */
  const plain = ({ text, links, open: ids }) => [
    ...text.flatMap((block) =>
      typeof block === 'string'
        ? [block]
        : 'quote' in block
          ? [`  “${block.quote}”`]
          : block.list.map((item) => `  - ${item}`),
    ),
    ...links.map(({ label, href }) => `  ${label}: ${href}`),
    ...ids.map((id) => `Type start ${id} to open ${find(id)?.title ?? id}.`),
  ];
  /** A window by its id or its title, in any case. @param {string} name */
  const find = (name) =>
    config.windows.find(
      ({ id, title }) =>
        id === name.toLowerCase() || title.toLowerCase() === name.toLowerCase(),
    );

  /** @type {Record<string, (rest: string) => void>} */
  const READ = {
    about: () =>
      say(
        `${person.name}${person.fictional ? ' (made up)' : ''}`,
        person.place ? `${person.role} · ${person.place}` : person.role,
        '',
        ...person.about.flatMap((text) => [text, '']),
        ...person.links.map(({ label, href }) => `${label}: ${href}`),
      ),
    projects: () =>
      say(
        ...projects
          .toSorted((a, b) => b.year - a.year)
          .flatMap(({ title, year, summary, tags, href }) => [
            `${year}  ${title}`,
            `      ${summary}`,
            ...(tags.length ? [`      ${tags.join(', ')}`] : []),
            ...(href ? [`      ${href}`] : []),
            '',
          ]),
      ),
    notes: () =>
      say(
        ...notes
          .toSorted((a, b) => b.date.localeCompare(a.date))
          .flatMap(({ date, title, text }) => [
            `${date}  ${title}`,
            ...text.map((paragraph) => `      ${paragraph}`),
            '',
          ]),
      ),
  };

  /** @type {Record<string, (rest: string) => void>} */
  const COMMANDS = {
    help: () => say(...HELP),
    dir: () => {
      const width = Math.max(...config.windows.map(({ id }) => id.length)) + 3;
      say(
        ' Windows on this desktop',
        '',
        ...config.windows.map(
          ({ id, title }) => `   ${id.padEnd(width)}${title}`,
        ),
        '',
        `        ${config.windows.length} windows`,
      );
    },
    start: (rest) => {
      const entry = find(rest.trim());
      if (!rest.trim()) say('Which window? Type dir to see them.');
      else if (!entry)
        say(`There is no window called ${rest.trim()}. Type dir to see them.`);
      else {
        say(`Opening ${entry.title}.`);
        open(entry.id);
      }
    },
    type: (rest) => {
      const what = rest.trim().toLowerCase().replace(/\.js$/, '');
      if (Object.hasOwn(READ, what)) READ[what]('');
      else say('Type about, projects or notes.');
    },
    ask: (rest) =>
      rest
        ? say(...plain(asker.answer(rest)))
        : say(
            `Ask what? Type ask and a question, such as: ask who is ${person.name.trim().split(/\s+/)[0]}`,
          ),
    whoami: () =>
      say(`${person.name}${person.fictional ? ', who is made up' : ''}`),
    date: () =>
      say(
        `The date is ${new Date().toLocaleDateString(lang, { dateStyle: 'full' })}.`,
      ),
    time: () => say(`The time is ${new Date().toLocaleTimeString(lang)}.`),
    echo: (rest) => say(rest),
    cls: () => log.replaceChildren(),
    exit: () => close(),
  };
  /** @type {Record<string, string>} */
  const ALIASES = {
    '?': 'help',
    ls: 'dir',
    open: 'start',
    cat: 'type',
    clear: 'cls',
    quit: 'exit',
  };

  /** @param {string} line */
  function run(line) {
    say(`${prompt}${line}`);
    const word = line.trim().split(/\s+/)[0] ?? '';
    if (!word) return;
    const lower = word.toLowerCase();
    const name = Object.hasOwn(ALIASES, lower) ? ALIASES[lower] : lower;
    const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
    if (command) command(line.trim().slice(word.length).trim());
    else
      say(
        `'${word}' is not a command here. Type help to see the ones there are.`,
      );
    if (name !== 'cls') say('');
  }

  /** @type {string[]} */
  const history = [];
  /** How far back in the history the line is, and what was typed before going there. */
  let back = 0;
  let draft = '';
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const line = input.value;
      if (line.trim()) history.push(line);
      back = 0;
      input.value = '';
      run(line);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const to = Math.min(
        history.length,
        Math.max(0, back + (event.key === 'ArrowUp' ? 1 : -1)),
      );
      // Nowhere further to go: the line stays as it is.
      if (to === back) return;
      if (back === 0) draft = input.value;
      back = to;
      input.value = back ? history[history.length - back] : draft;
    } else if (event.key === 'Escape' && input.value) {
      // A line being typed goes first; on an empty line Escape closes the window, as it does any other.
      event.preventDefault();
      input.value = '';
      back = 0;
    }
  });
  // A click anywhere goes to the line, unless it was to select some text.
  host.addEventListener('click', () => {
    if (!getSelection()?.toString()) input.focus({ preventScroll: true });
  });

  say(`${config.name} shell. Type help to see what it knows.`, '');
  // The line takes the focus only while this window still has it: another window opened meanwhile keeps its own.
  if (host.closest('.window')?.contains(document.activeElement))
    input.focus({ preventScroll: true });
}
