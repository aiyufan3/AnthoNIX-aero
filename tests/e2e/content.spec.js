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

test('About shows the person, says when they are made up, and opens links safely', async ({
  page,
}, info) => {
  await arrive(page, info.config.metadata.own);
  const body = await show(page, 'about');
  await expect(body.getByRole('heading', { name: person.name })).toBeVisible();
  await page.locator('[data-window="about"] .window-close').click();
  // The first window says whose desktop it is, and whether they are made up.
  const welcome = await show(page, 'welcome');
  await expect(welcome).toContainText(
    person.fictional
      ? `It belongs to ${person.name}, who is made up`
      : `It belongs to ${person.name}.`,
  );
  await page.locator('[data-window="welcome"] .window-close').click();
  await show(page, 'about');
  await expect(body.locator('.notice')).toHaveCount(person.fictional ? 1 : 0);
  await expect(body.locator('> p:not(.notice)')).toHaveText(person.about);
  for (const { label, href } of person.links) {
    const link = body.getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', href);
    if (href.startsWith('mailto:'))
      await expect(link).not.toHaveAttribute('target', /./);
    else {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  }
});

test('Projects and Notes show every entry, newest first', async ({
  page,
}, info) => {
  await arrive(page, info.config.metadata.own);
  const cards = await show(page, 'projects');
  await expect(cards.locator('.card h3')).toHaveText(
    projects.toSorted((a, b) => b.year - a.year).map((x) => x.title),
  );
  await page.locator('[data-window="projects"] .window-close').click();
  const writing = await show(page, 'notes');
  const newest = notes.toSorted((a, b) => b.date.localeCompare(a.date));
  await expect(writing.locator('.note h3')).toHaveText(
    newest.map((x) => x.title),
  );
  expect(
    await writing
      .locator('.note time')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('datetime'))),
  ).toEqual(newest.map((x) => x.date));
});

test('a new project is one entry in content/projects.js, and a real person is not called made up', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'one build is enough');
  const project = copyProject();
  try {
    const projectsFile = join(project, 'content/projects.js');
    // Added at the end of each file, so that only sorting can put them first.
    writeFileSync(
      projectsFile,
      readFileSync(projectsFile, 'utf8').replace(
        /\];\s*$/,
        "{ title: 'Lighthouse Log', year: 2999, summary: 'Added in one place.', tags: [] }];\n",
      ),
    );
    const notesFile = join(project, 'content/notes.js');
    writeFileSync(
      notesFile,
      readFileSync(notesFile, 'utf8').replace(
        /\];\s*$/,
        "{ date: '2999-01-01', title: 'From the far future', text: ['Added in one place.'] }];\n",
      ),
    );
    const personFile = join(project, 'content/person.js');
    writeFileSync(
      personFile,
      readFileSync(personFile, 'utf8').replace(
        'fictional: true',
        'fictional: false',
      ),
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
      const cards = await show(page, 'projects');
      await expect(cards.locator('.card h3').first()).toHaveText(
        'Lighthouse Log',
      );
      await expect(cards.locator('.notice')).toHaveCount(0);
      await page.locator('[data-window="projects"] .window-close').click();
      const about = await show(page, 'about');
      await expect(about.locator('.notice')).toHaveCount(0);
      await page.locator('[data-window="about"] .window-close').click();
      const writing = await show(page, 'notes');
      await expect(writing.locator('.note h3').first()).toHaveText(
        'From the far future',
      );
    } finally {
      server.close();
    }
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
