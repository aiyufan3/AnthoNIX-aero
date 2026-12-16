import { expect, test as base } from '@playwright/test';

/** A page on which anything that goes wrong fails the test, unless the test takes it out of `problems` itself. */
export const test = /** @type {typeof base.extend<{ problems: string[] }>} */ (
  base.extend
)({
  problems: [
    async ({ page }, use) => {
      /** @type {string[]} */
      const problems = [];
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type()))
          problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('requestfailed', (request) =>
        problems.push(`failed ${request.url()}`),
      );
      page.on('response', (response) => {
        if (response.status() >= 400)
          problems.push(`${response.status()} ${response.url()}`);
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
