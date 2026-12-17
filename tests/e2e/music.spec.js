// Music: the songs play in YouTube's player, which comes only when a song is asked for. A player of the tests' own
// stands in for YouTube's: it answers as YouTube's embed does, and keeps what it was told.
import config from '../../aero.config.js';
import music from '../../content/music.js';
import { arrive, expect, openIcon, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

const YOUTUBE = 'https://www.youtube-nocookie.com';
const { tracks } = music;

/** A player that answers as YouTube's embed does; `broken` names a video it will not play. @param {string} broken */
const player = (broken) => `<!doctype html><body><script>
const query = new URLSearchParams(location.search);
const to = query.get('origin');
let time = 0;
let timer = 0;
window.heard = [];
const say = (event, info) => parent.postMessage(JSON.stringify({ event, info, id: 1, channel: 'widget' }), to);
const play = () => {
  clearInterval(timer);
  timer = setInterval(() => say('infoDelivery', { currentTime: (time += 1) }), 1000);
  say('infoDelivery', { playerState: 1, duration: 200, currentTime: time });
};
addEventListener('message', (event) => {
  const data = JSON.parse(event.data);
  heard.push(data.event === 'command' ? data.func + ' ' + JSON.stringify(data.args) : data.event);
  if (data.event === 'listening' && !window.ready) {
    window.ready = true;
    say('initialDelivery', { playerState: 5, currentTime: 0, duration: 200, volume: 100, muted: false });
    say('onReady', null);
    if (query.get('autoplay') === '1') play();
  }
  if (data.event !== 'command') return;
  const [first] = data.args;
  if (data.func === 'playVideo') play();
  if (data.func === 'pauseVideo') {
    clearInterval(timer);
    say('infoDelivery', { playerState: 2 });
  }
  if (data.func === 'seekTo') say('infoDelivery', { currentTime: (time = first) });
  if (data.func === 'loadVideoById') {
    time = 0;
    if (first === ${JSON.stringify(broken)}) say('onError', 150);
    else play();
  }
  if (data.func === 'setVolume') say('infoDelivery', { volume: first });
  if (data.func === 'mute') say('infoDelivery', { muted: true });
});
</script></body>`;

/** What the stand-in player has been told. @param {Page} page */
const heard = (page) =>
  page
    .frameLocator('.music-frame')
    .locator('body')
    .evaluate(
      () => /** @type {string[]} */ (/** @type {any} */ (window).heard),
    );
/** @param {Page} page */
const playButton = (page) => page.locator('.music-play');
/** @param {Page} page @param {'click' | 'tap'} how @param {import('@playwright/test').Locator} [what] */
const press = (page, how, what = playButton(page)) =>
  how === 'tap' ? what.tap() : what.click();

/** Requests to YouTube, by host. @type {string[]} */
let asked = [];

test.beforeEach(async ({ page }, info) => {
  test.skip(
    !config.windows.some(({ id }) => id === 'music'),
    'no music window',
  );
  asked = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin === YOUTUBE) asked.push(request.url());
  });
  await page.route(`${YOUTUBE}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: player(tracks[1].video) }),
  );
  await arrive(page, info.config.metadata.own);
  await openIcon(page, 'music');
  await expect(page.locator('.music-row')).toHaveCount(tracks.length);
});

test('it lists the songs, says where they play from, and asks YouTube for nothing before Play', async ({
  page,
}) => {
  for (const [n, { title, artist }] of tracks.entries()) {
    const row = page.locator('.music-row').nth(n);
    await expect(row).toContainText(title);
    await expect(row).toContainText(artist);
  }
  await expect(page.locator('.music-cover')).toContainText(tracks[0].title);
  await expect(page.locator('.music-cover')).toContainText(
    'The songs play from YouTube',
  );
  await expect(page.locator('.music-frame')).toHaveCount(0);
  expect(asked).toEqual([]);
  // The page lets that one player into a frame, and nothing else.
  expect(
    await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content'),
  ).toContain(`frame-src ${YOUTUBE}`);
});

test("Play brings YouTube's player for the first song, and the buttons follow it", async ({
  page,
}, info) => {
  const how = info.project.use.hasTouch ? 'tap' : 'click';
  await press(page, how);
  const frame = page.locator('.music-frame');
  await expect(frame).toHaveCount(1);
  const address = new URL((await frame.getAttribute('src')) ?? '');
  expect(address.origin + address.pathname).toBe(
    `${YOUTUBE}/embed/${tracks[0].video}`,
  );
  expect(address.searchParams.get('enablejsapi')).toBe('1');
  expect(address.searchParams.get('origin')).toBe(
    new URL(info.config.metadata.own).origin,
  );
  expect(await frame.getAttribute('referrerpolicy')).toBe(
    'strict-origin-when-cross-origin',
  );
  await expect(playButton(page)).toHaveAttribute('aria-label', 'Pause');
  await expect(page.locator('.music-clock')).toContainText('/ 3:20');
  await expect(page.locator('.music-row').first()).toHaveAttribute(
    'data-playing',
  );
  await expect(page.locator('.music-row').first()).toContainText('3:20');
  await expect(page.locator('.music [aria-live="polite"]')).toHaveText(
    `Playing ${tracks[0].title}, by ${tracks[0].artist}.`,
  );
  await press(page, how);
  await expect(playButton(page)).toHaveAttribute('aria-label', 'Play');
  await expect.poll(() => heard(page)).toContain('pauseVideo []');
});

test('Next, a double click and Enter play the song asked for; one YouTube will not play is passed over', async ({
  page,
}, info) => {
  test.skip(Boolean(info.project.use.hasTouch), 'a mouse and keys');
  await playButton(page).click();
  await expect(playButton(page)).toHaveAttribute('aria-label', 'Pause');
  // The second song will not play here: it is marked, and the third plays.
  await page.getByRole('button', { name: 'Next' }).click();
  const second = page.locator('.music-row').nth(1);
  await expect(second).toHaveAttribute('data-failed');
  await expect(second).toContainText('Not here');
  await expect(page.locator('.music-row').nth(2)).toHaveAttribute(
    'data-playing',
  );
  await expect
    .poll(() => heard(page))
    .toEqual(
      expect.arrayContaining([
        `loadVideoById ${JSON.stringify([tracks[1].video])}`,
        `loadVideoById ${JSON.stringify([tracks[2].video])}`,
      ]),
    );
  // Back from the third, it passes over the second again: the first plays, and the second is not asked for twice.
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.locator('.music-row').first()).toHaveAttribute(
    'data-playing',
  );
  expect(
    (await heard(page)).filter(
      (line) => line === `loadVideoById ${JSON.stringify([tracks[1].video])}`,
    ),
  ).toHaveLength(1);
  await page.locator('.music-row').nth(4).dblclick();
  await expect(page.locator('.music-row').nth(4)).toHaveAttribute(
    'data-playing',
  );
  await page.locator('.music-row').nth(4).press('Home');
  await expect(page.locator('.music-row').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.music-row').first()).toHaveAttribute(
    'data-playing',
  );
  // Well into a song, Previous starts it again.
  const seek = page.getByRole('slider', { name: 'Position in the song' });
  await seek.fill('30');
  await seek.dispatchEvent('change');
  await page.getByRole('button', { name: 'Previous' }).click();
  await expect
    .poll(() => heard(page))
    .toEqual(expect.arrayContaining(['seekTo [30,true]', 'seekTo [0,true]']));
});

test('the volume and the mute button reach the player, and closing the window stops the music', async ({
  page,
}, info) => {
  const how = info.project.use.hasTouch ? 'tap' : 'click';
  await press(page, how);
  await expect(playButton(page)).toHaveAttribute('aria-label', 'Pause');
  const volume = page.getByRole('slider', { name: 'Volume' });
  if (await volume.isVisible()) {
    await volume.fill('40');
    await expect
      .poll(() => heard(page))
      .toEqual(expect.arrayContaining(['setVolume [40]']));
  }
  const mute = page.getByRole('button', { name: 'Mute' });
  await press(page, how, mute);
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => heard(page)).toContain('mute []');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-window="music"]')).toHaveCount(0);
  await expect(page.locator('.music-frame')).toHaveCount(0);
});

test('on a phone a tap on a song plays it', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch, 'a finger');
  await page.locator('.music-row').nth(2).tap();
  await expect(page.locator('.music-frame')).toHaveCount(1);
  expect(
    new URL((await page.locator('.music-frame').getAttribute('src')) ?? '')
      .pathname,
  ).toBe(`/embed/${tracks[2].video}`);
  await expect(playButton(page)).toHaveAttribute('aria-label', 'Pause');
});
