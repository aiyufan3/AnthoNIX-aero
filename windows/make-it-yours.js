// How to turn this desktop into your own.
import { el } from '../src/dom.js';

const code = (/** @type {string} */ text) => el('code', {}, text);

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host) {
  host.append(
    el('h3', {}, 'Two places make it yours'),
    el(
      'ol',
      {},
      el('li', {}, 'Fork the repository.'),
      el(
        'li',
        {},
        'Open ',
        code('aero.config.js'),
        ' and change the name, the title and the tint.',
      ),
      el(
        'li',
        {},
        'Put yourself in ',
        code('content/'),
        ': ',
        code('person.js'),
        ', ',
        code('projects.js'),
        ', ',
        code('notes.js'),
        ' and the songs in ',
        code('music.js'),
        '. Set ',
        code('fictional'),
        ' to false in ',
        code('person.js'),
        '.',
      ),
      el('li', {}, 'Run ', code('npm start'), ' to see it.'),
    ),
    el('h3', {}, 'Let a language model answer'),
    el(
      'p',
      {},
      'Build the proxy that ',
      code('docs/proxy.md'),
      ' describes, which an AI agent can do from that page alone, and put its address in ',
      code('proxy'),
      '. AskAnthony answers from the desktop whenever it cannot.',
    ),
    el('h3', {}, 'Add a window'),
    el(
      'p',
      {},
      'Add a line to ',
      code('windows'),
      ' in the same file, then a file named after its id in the ',
      code('windows'),
      ' folder.',
    ),
    el(
      'pre',
      { tabindex: '0', 'aria-label': 'Example' },
      code(
        "// aero.config.js\n{ id: 'hello', title: 'Hello', icon: 'chat' }\n\n// windows/hello.js\nexport function render(host) {\n  host.textContent = 'Hello';\n}",
      ),
    ),
  );
}
