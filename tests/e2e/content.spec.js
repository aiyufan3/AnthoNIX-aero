// The windows that show content/: whatever the person, projects and notes are, they show all of it, in order,
// and say so while the person is made up.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import config from '../../aero.config.js';
import notes from '../../content/notes.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import { createSite } from '../../scripts/serve.js';
import { copyProject } from '../site/make.js';
import { arrive, expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

/** A link by its whole name: the words, and for one that opens a new tab, what it says about that. @param {string} label */
const named = (label) =>
  new RegExp(
    `^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(opens in a new tab\\))?$`,
  );
/** @typedef {import('@playwright/test').Locator} Locator */

/** @param {Page} page @param {string} id */
async function show(page, id) {
  test.skip(
    !config.windows.some((entry) => entry.id === id),
    `no ${id} window`,
  );
  await page.locator(`[data-opens="${id}"]`).press('Enter');
  const body = page.locator(`[data-window="${id}"] .window-body`);
  await expect(body.locator('> *').first()).toBeVisible();
  // Nothing in it is wider than the window.
  expect(
    await body.evaluate((node) => node.scrollWidth <= node.clientWidth),
  ).toBe(true);
  return body;
}

/** @param {Page} page @param {string} id */
const hide = (page, id) =>
  page.locator(`[data-window="${id}"] .window-close`).click();

/** A link to another site opens a new tab, says so, and tells it nothing; a mail link does none of that. @param {Locator} link @param {string} href */
async function opensSafely(link, href) {
  await expect(link).toHaveAttribute('href', href);
  if (/^mailto:/i.test(href)) {
    await expect(link).not.toHaveAttribute('target', /./);
    await expect(link).not.toContainText('new tab');
  } else {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(link).toHaveAccessibleName(/\(opens in a new tab\)$/);
  }
}

test('About shows the person, says when they are made up, and opens links safely', async ({
  page,
}, info) => {
  await arrive(page, info.config.metadata.own);
  // The first window says whose desktop it is, and whether they are made up.
  const welcome = await show(page, 'welcome');
  await expect(welcome).toContainText(
    person.fictional
      ? `It belongs to ${person.name}, a made-up person`
      : `It belongs to ${person.name}.`,
  );
  await hide(page, 'welcome');
  const body = await show(page, 'about');
  await expect(body.getByRole('heading', { name: person.name })).toBeVisible();
  await expect(body.locator('.monogram')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  // It grows with the text around it: twice the letters, twice the circle.
  expect(
    await body.locator('.monogram').evaluate((node) => {
      const before = node.getBoundingClientRect().width;
      const size = parseFloat(getComputedStyle(node).fontSize);
      /** @type {HTMLElement} */ (node).style.fontSize = `${size * 2}px`;
      const after = node.getBoundingClientRect().width;
      /** @type {HTMLElement} */ (node).style.fontSize = '';
      return after / before;
    }),
  ).toBeCloseTo(2, 1);
  await expect(body.locator('.notice')).toHaveCount(person.fictional ? 1 : 0);
  await expect(body.locator('> p:not(.notice)')).toHaveText(person.about);
  await expect(body.getByRole('heading', { name: 'Elsewhere' })).toHaveCount(
    person.links.length ? 1 : 0,
  );
  for (const { label, href } of person.links)
    await opensSafely(body.getByRole('link', { name: named(label) }), href);
});

test('Projects and Notes show every entry, newest first, and say when they are made up', async ({
  page,
}, info) => {
  await arrive(page, info.config.metadata.own);
  const cards = await show(page, 'projects');
  const newestProjects = projects.toSorted((a, b) => b.year - a.year);
  // In order; a linked title also says, unseen, that it opens a new tab.
  await expect(cards.locator('.card h3')).toContainText(
    newestProjects.map((x) => x.title),
  );
  await expect(cards.locator('.card h3')).toHaveCount(newestProjects.length);
  await expect(cards.locator('.notice')).toHaveCount(person.fictional ? 1 : 0);
  // Lists stay lists for a screen reader, though they are drawn without bullets.
  await expect(cards.locator('ul.cards')).toHaveAttribute('role', 'list');
  for (const tags of await cards.locator('ul.tags').all())
    await expect(tags).toHaveAttribute('role', 'list');
  for (const { title, href } of newestProjects)
    if (href)
      await opensSafely(cards.getByRole('link', { name: named(title) }), href);
  await hide(page, 'projects');
  const writing = await show(page, 'notes');
  const newest = notes.toSorted((a, b) => b.date.localeCompare(a.date));
  await expect(writing.locator('.note h3')).toHaveText(
    newest.map((x) => x.title),
  );
  await expect(writing.locator('.notice')).toHaveCount(
    person.fictional ? 1 : 0,
  );
  expect(
    await writing
      .locator('.note time')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('datetime'))),
  ).toEqual(newest.map((x) => x.date));
});

test('a new project or note is one entry, a real person is not called made up, and long words stay inside', async ({
  page,
}) => {
  const project = copyProject();
  const long = 'Lighthouse'.repeat(12);
  try {
    // Added at the end of each file, so that only sorting can put them first.
    const append = (
      /** @type {string} */ name,
      /** @type {string} */ entry,
    ) => {
      const file = join(project, 'content', name);
      writeFileSync(
        file,
        readFileSync(file, 'utf8').replace(/\];\s*$/, `${entry}];\n`),
      );
    };
    append(
      'projects.js',
      `{ title: '${long}', year: 2999, summary: 'Added in one place: https://example.com/${long}', tags: ['${long}'] }`,
    );
    append(
      'notes.js',
      `{ date: '2999-01-01', title: 'From the far future', text: ['${long}'] }`,
    );
    const personFile = join(project, 'content/person.js');
    writeFileSync(
      personFile,
      readFileSync(personFile, 'utf8')
        .replace('fictional: true', 'fictional: false')
        .replace(/links: \[[^\]]*\]/s, 'links: []')
        .replace(/\n\s*place: '[^']*',/, ''),
    );
    const built = spawnSync('node', ['scripts/build.js'], {
      cwd: project,
      encoding: 'utf8',
    });
    expect(built.status, built.stderr).toBe(0);
    const server = createSite(join(project, 'dist'), '/');
    await new Promise((resolve) =>
      server.listen(0, '127.0.0.1', () => resolve(null)),
    );
    const { port } = /** @type {import('node:net').AddressInfo} */ (
      server.address()
    );
    try {
      await arrive(page, `http://127.0.0.1:${port}/`);
      const welcome = await show(page, 'welcome');
      await expect(welcome).toContainText(`It belongs to ${person.name}.`);
      await expect(welcome).not.toContainText(/made[ -]up/);
      await hide(page, 'welcome');
      const cards = await show(page, 'projects');
      await expect(cards.locator('.card h3').first()).toHaveText(long);
      await expect(cards.locator('.notice')).toHaveCount(0);
      await hide(page, 'projects');
      const about = await show(page, 'about');
      await expect(about.locator('.notice')).toHaveCount(0);
      await expect(
        about.getByRole('heading', { name: 'Elsewhere' }),
      ).toHaveCount(0);
      // Without a place, the line under the name is the role alone.
      await expect(about.locator('.profile .meta')).toHaveText(person.role);
      await hide(page, 'about');
      const writing = await show(page, 'notes');
      await expect(writing.locator('.note h3').first()).toHaveText(
        'From the far future',
      );
      await expect(writing.locator('.notice')).toHaveCount(0);
    } finally {
      server.close();
    }
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
