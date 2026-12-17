// AskAnthony: questions about the person and this desktop, answered from what its windows hold, in a conversation
// as the messengers of that time showed one. Questions to start from, and windows that say more, are command
// links. The answers come from src/answers.js, which invents nothing.
import notes from '../content/notes.js';
import person from '../content/person.js';
import projects from '../content/projects.js';
import { answerer } from '../src/answers.js';
import {
  fiction,
  links,
  noteProblems,
  personProblems,
  projectProblems,
} from '../src/content.js';
import { el } from '../src/dom.js';

export const problems = () => [
  ...personProblems(person),
  ...projectProblems(projects),
  ...noteProblems(notes),
];

/** The most messages it keeps; older ones go. */
const KEEP = 60;

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host, { config, open }) {
  const ask = answerer({ config, person, projects, notes });
  host.classList.add('ask');
  const log = el('div', {
    class: 'ask-log',
    role: 'log',
    'aria-label': 'Conversation',
  });
  const input = el('input', {
    class: 'ask-input',
    type: 'text',
    'aria-label': 'Question',
    placeholder: 'Ask a question',
    maxlength: '300',
    autocomplete: 'off',
    enterkeyhint: 'send',
  });
  const form = el(
    'form',
    { class: 'ask-form' },
    input,
    el('button', { class: 'glass-button', type: 'submit' }, 'Ask'),
  );
  host.append(...fiction(person), log, form);

  /** @param {string} id */
  const titleOf = (id) =>
    config.windows.find((entry) => entry.id === id)?.title ?? id;

  /** A command link, as the dialogs of that time offered a choice. @param {string} text @param {() => void} act */
  const command = (text, act) => {
    const button = el(
      'button',
      { class: 'command-link', type: 'button' },
      text,
    );
    button.addEventListener('click', act);
    return button;
  };

  /** @param {'you' | 'them'} from @param {Node[]} said */
  const post = (from, said) => {
    log.append(
      el(
        'div',
        { class: `ask-message ask-${from}` },
        el(
          'p',
          { class: 'ask-who' },
          from === 'you' ? 'You say:' : `${ask.name} says:`,
        ),
        el('div', { class: 'ask-said' }, ...said),
      ),
    );
    while (log.childElementCount > KEEP) log.firstElementChild?.remove();
    log.scrollTop = log.scrollHeight;
  };

  /** @param {import('../src/answers.js').Answer} answer */
  const reply = (answer) => {
    const actions = [
      ...answer.open.map((id) =>
        command(`Open ${titleOf(id)}`, () => open(id)),
      ),
      ...(answer.suggest
        ? ask.suggestions.map((question) =>
            command(question, () => {
              asked(question);
              input.focus({ preventScroll: true });
            }),
          )
        : []),
    ];
    post('them', [
      ...answer.text.map((block) =>
        typeof block === 'string'
          ? el('p', {}, block)
          : 'quote' in block
            ? el('blockquote', {}, el('p', {}, block.quote))
            : el('ul', {}, ...block.list.map((item) => el('li', {}, item))),
      ),
      ...(answer.links.length ? [links(answer.links)] : []),
      ...(actions.length
        ? [el('div', { class: 'ask-actions' }, ...actions)]
        : []),
    ]);
  };

  /** @param {string} question */
  const asked = (question) => {
    const text = question.trim();
    if (!text) return;
    post('you', [el('p', {}, text)]);
    reply(ask.answer(text));
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = input.value;
    input.value = '';
    asked(question);
  });
  input.addEventListener('keydown', (event) => {
    // A question being typed goes first; on an empty line Escape closes the window, as it does any other.
    if (event.key === 'Escape' && !event.isComposing && input.value) {
      event.preventDefault();
      input.value = '';
    }
  });

  reply(ask.greeting);
  // The line takes the focus only while this window still has it, and not on a touch screen, where it would bring
  // up the keyboard over the answers before anything was asked.
  if (
    !matchMedia('(pointer: coarse)').matches &&
    host.closest('.window')?.contains(document.activeElement)
  )
    input.focus({ preventScroll: true });
}
