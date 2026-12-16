// Fails when it is tidied up.

/** @type {import('../../../src/types.js').WindowModule['render']} */
export function render(host) {
  host.textContent = 'Fine so far';
  return () => {
    throw new Error('on purpose');
  };
}
