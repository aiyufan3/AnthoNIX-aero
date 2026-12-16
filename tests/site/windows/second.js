/** @type {import('../../../src/types.js').WindowModule['render']} */
export function render(host) {
  host.textContent = 'The second window. '.repeat(120);
}
