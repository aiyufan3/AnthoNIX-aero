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

  /** Where the focus would bring up a keyboard over the answers. */
  const touch = () => matchMedia('(pointer: coarse)').matches;
  /** The line takes the focus, where that brings up no keyboard. */
  const backToLine = () => {
    if (!touch()) input.focus({ preventScroll: true });
  };

  /** @param {'you' | 'them'} from @param {Node[]} said */
  const post = (from, said) => {
    const message = el(
      'div',
      { class: `ask-message ask-${from}` },
      el(
        'p',
        { class: 'ask-who' },
        from === 'you' ? 'You say:' : `${ask.name} says:`,
      ),
      el('div', { class: 'ask-said' }, ...said),
    );
    log.append(message);
    while (log.childElementCount > KEEP) log.firstElementChild?.remove();
    return message;
  };

  /**
   * Shows the newest exchange: all of it when it fits, or else from its start down, so that a long answer is read
   * from its first line.
   * @param {HTMLElement} start
   */
  const reveal = (start) => {
    const at =
      start.getBoundingClientRect().top -
      log.getBoundingClientRect().top +
      log.scrollTop;
    log.scrollTop =
      log.scrollHeight - at <= log.clientHeight ? log.scrollHeight : at - 6;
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
              backToLine();
            }),
          )
        : []),
    ];
    return post('them', [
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
    const said = post('you', [el('p', {}, text)]);
    reply(ask.answer(text));
    reveal(said);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = input.value;
    input.value = '';
    asked(question);
    // After a click on Ask the next question goes to the line too, as a messenger's did.
    backToLine();
  });
  input.addEventListener('keydown', (event) => {
    // A question being typed goes first; on an empty line Escape closes the window, as it does any other.
    if (event.key === 'Escape' && !event.isComposing && input.value) {
      event.preventDefault();
      input.value = '';
    }
  });

  reveal(reply(ask.greeting));
  // The line takes the focus only while this window still has it: another window opened meanwhile keeps its own.
  if (host.closest('.window')?.contains(document.activeElement)) backToLine();
}
