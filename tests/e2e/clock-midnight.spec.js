// At midnight the calendar moves to the new day, even while it is open.
import { arrive, expect, test } from './problems.js';

test('past midnight on the last day of the year the calendar shows the new month, with today marked', async ({
  page,
}) => {
  // Standing still until the test moves it, however slow the machine.
  await page.clock.install({ time: new Date('2026-12-31T23:59:56') });
  await page.clock.pauseAt(new Date('2026-12-31T23:59:57'));
  await arrive(page);
  await page.locator('.clock').click();
  const flyout = page.locator('.clock-flyout');
  await expect(flyout.locator('.calendar-month')).toHaveText('December 2026');
  await expect(flyout.locator('td[aria-current="date"]')).toHaveText('31');
  await page.clock.runFor(4_000);
  await expect(flyout.locator('.calendar-month')).toHaveText('January 2027');
  await expect(flyout.locator('td[aria-current="date"]')).toHaveText('1');
  await expect(flyout.locator('.flyout-date')).toHaveText(/January 1, 2027/);
});
