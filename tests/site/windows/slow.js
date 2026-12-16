// Draws only when the test lets it, and leaves a note when it is tidied up.

/** @type {import('../../../src/types.js').WindowModule['render']} */
export async function render(host) {
  await new Promise((done) =>
    addEventListener('let-slow-draw', done, { once: true }),
  );
  host.textContent = 'Drawn late';
  return () => {
    document.body.dataset.tidied = 'yes';
  };
}
