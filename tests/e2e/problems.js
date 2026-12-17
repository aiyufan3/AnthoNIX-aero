import { expect, test as base } from '@playwright/test';

/**
 * A page on which anything that goes wrong fails the test, unless the test takes it out of `problems` itself; and a
 * browser that has opened the site once before its first test.
 */
export const test =
  /** @type {typeof base.extend<{ problems: string[] }, { warm: void }>} */ (
    base.extend
  )({
    // On a slow machine the first page a browser opens takes seconds to come to life: on CI the first WebKit test of a
    // run once waited out its five seconds that way. Each worker opens the site once, before its first test, and a
    // test never pays for the start of its browser. A failure here is left to the tests to find.
    warm: [
      async ({ browser }, use, worker) => {
        const page = await browser.newPage();
        try {
          await page.goto(String(worker.config.metadata.own), {
            timeout: 30_000,
          });
          await page.keyboard.press('Escape');
          await page
            .locator('#startup')
            .waitFor({ state: 'detached', timeout: 30_000 });
        } catch {
          // Warming up is a courtesy; the tests say what is wrong.
        } finally {
          await page.close();
        }
        await use();
      },
      { scope: 'worker', auto: true },
    ],
    problems: [
      async ({ page }, use) => {
        /** @type {string[]} */
        const problems = [];
        page.on('console', (message) => {
          if (['error', 'warning'].includes(message.type()))
            problems.push(message.text());
        });
        page.on('pageerror', (error) => problems.push(String(error)));
        page.on('requestfailed', (request) => {
          // Leaving a page cuts off a sound that was still loading; that is no fault of the page.
          if (
            request.resourceType() === 'media' &&
            /abort|cancel/i.test(request.failure()?.errorText ?? '')
          )
            return;
          problems.push(`failed ${request.url()}`);
        });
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

/**
 * Opens a desktop icon the way a visitor would: a double click with a mouse, a tap with a finger.
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 */
export async function openIcon(page, id) {
  const icon = page.locator(`[data-opens="${id}"]`);
  if (test.info().project.use.hasTouch) await icon.tap();
  else await icon.dblclick();
}

/**
 * Opens the page and goes past the startup screen at once, as a visitor in a hurry does: Enter starts it where it
 * waits for a press, and Escape skips the rest.
 * @param {import('@playwright/test').Page} page
 * @param {string} [url]
 */
export async function arrive(page, url = './') {
  await page.goto(url);
  const startup = page.locator('#startup');
  if (await startup.getByRole('button', { name: 'Enter' }).count())
    await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(startup).toHaveCount(0);
}

/**
 * Arrives with the page's clock standing still at a given moment, however slow the machine. The clock runs while the
 * startup screen leaves, because a timer ends it when its fade is never seen to finish, and stops at the moment once
 * the desktop is up.
 * @param {import('@playwright/test').Page} page
 * @param {Date} time
 */
export async function arriveAt(page, time) {
  await page.clock.install({ time: new Date(time.getTime() - 60_000) });
  await arrive(page);
  await page.clock.pauseAt(time);
}
