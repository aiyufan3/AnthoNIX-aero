// The site as aero.config.js describes it, whatever that is.
import config from '../../aero.config.js';
import { arrive, expect, test } from './problems.js';

test('every configured window opens from its icon and closes again', async ({
  page,
}, info) => {
  await arrive(page, info.config.metadata.own);
  await expect(page).toHaveTitle(config.title);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('.start-name')).toHaveText(config.name);
  await page.keyboard.press('Escape');
  for (const { id } of config.windows) {
    const icon = page.locator(`[data-opens="${id}"]`);
    const opened = page.locator(`[data-window="${id}"]`);
    await icon.click();
    await expect(opened.locator('.window-body')).not.toBeEmpty();
    await expect(opened.getByRole('alert')).toHaveCount(0);
    await opened.locator('.window-close').click();
    await expect(opened).toHaveCount(0);
  }
});

test('the page lets nothing run or load but its own files', async ({
  page,
  problems,
}, info) => {
  await page.goto(info.config.metadata.own);
  const ran = await page.evaluate(async () => {
    const script = document.createElement('script');
    script.textContent = 'window.ran = true';
    document.body.append(script);
    const call = await fetch('./index.html').then(
      () => 'fetched',
      () => 'blocked',
    );
    return { ran: 'ran' in window, call };
  });
  expect(ran).toEqual({ ran: false, call: 'blocked' });
  expect(problems.length).toBeGreaterThan(0);
  problems.length = 0;
});
