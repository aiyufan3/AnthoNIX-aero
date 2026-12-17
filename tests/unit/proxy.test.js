// What the page and a proxy agree on (src/proxy.js), and the check that tells a proxy's builder whether theirs keeps
// to it (scripts/proxy-check.js), against stand-ins that do and do not.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { checkProxy } from '../../scripts/proxy-check.js';
import {
  AGREED,
  answerOf,
  askProxy,
  blocksOf,
  replyProblems,
  textOf,
} from '../../src/proxy.js';

const holdings = {
  windows: ['about', 'projects', 'ask'],
  links: [
    { label: 'Email', href: 'mailto:mira@example.com' },
    { label: 'Tidewatch', href: 'https://example.com/tidewatch' },
  ],
};

test('a reply is an answer, and windows, links and whether it knew, each as agreed', () => {
  assert.deepEqual(replyProblems({ answer: 'Hello.' }), []);
  assert.deepEqual(
    replyProblems({
      answer: 'Hello.',
      open: ['about'],
      links: ['https://example.com/tidewatch'],
      known: false,
      more: 'a field it does not know is left alone',
    }),
    [],
  );
  for (const [reply, wrong] of /** @type {[unknown, RegExp][]} */ ([
    [null, /JSON object/],
    [['Hello.'], /JSON object/],
    ['Hello.', /JSON object/],
    [{}, /^answer: /],
    [{ answer: '  ' }, /^answer: /],
    [{ answer: 'a'.repeat(AGREED.answer + 1) }, /^answer: .*2000/],
    [{ answer: 'Hi.', open: 'about' }, /^open: /],
    [{ answer: 'Hi.', links: [{ href: 'https://x.example' }] }, /^links: /],
    [{ answer: 'Hi.', known: 'yes' }, /^known: /],
  ]))
    assert.match(replyProblems(reply).join('\n'), wrong, JSON.stringify(reply));
});

test('the text of an answer becomes paragraphs and lists, and nothing in it becomes markup', () => {
  assert.deepEqual(
    blocksOf(
      'Mira Tidewell made three things.\r\nAll of them small.\n\nThey are:\n- Tidewatch\n* Bearing\n2) Fog Signal\nThat is all.\n\n  \n<b>Not bold</b>',
    ),
    [
      'Mira Tidewell made three things. All of them small.',
      'They are:',
      { list: ['Tidewatch', 'Bearing', 'Fog Signal'] },
      'That is all.',
      '<b>Not bold</b>',
    ],
  );
  assert.deepEqual(blocksOf('-not an item\n2026 was a year'), [
    '-not an item 2026 was a year',
  ]);
});

test("an answer points only to the windows and links the desktop has, with the content's own labels", () => {
  const answer = answerOf(
    {
      answer: 'Tidewatch is a tide clock.',
      open: ['projects', 'nowhere', 'projects'],
      links: [
        'https://elsewhere.example/',
        'https://example.com/tidewatch',
        'https://example.com/tidewatch',
      ],
    },
    holdings,
  );
  assert.deepEqual(answer, {
    text: ['Tidewatch is a tide clock.'],
    links: [{ label: 'Tidewatch', href: 'https://example.com/tidewatch' }],
    open: ['projects'],
    known: true,
    suggest: false,
  });
  assert.equal(
    answerOf({ answer: 'I cannot find that.', known: false }, holdings)
      ?.suggest,
    true,
  );
  assert.equal(answerOf({ answer: '' }, holdings), null);
  assert.equal(
    textOf({
      text: ['Two:', { list: ['one', 'two'] }, { quote: 'As said.' }],
      links: [],
      open: [],
      known: true,
      suggest: false,
    }),
    'Two:\n\n- one\n- two\n\nAs said.',
  );
});

/**
 * Puts a stand-in in place of fetch for one test.
 * @param {import('node:test').TestContext} t
 * @param {(url: string, init: RequestInit) => Promise<Response>} answer
 */
function standInFetch(t, answer) {
  /** @type {{ url: string, init: RequestInit }[]} */
  const calls = [];
  t.mock.method(
    globalThis,
    'fetch',
    (/** @type {string} */ url, /** @type {RequestInit} */ init) => {
      calls.push({ url, init });
      return answer(url, init);
    },
  );
  return calls;
}
const json = (/** @type {unknown} */ body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

test('a question goes to the proxy with the conversation so far, cut to size, and nothing else', async (t) => {
  const calls = standInFetch(t, async () => json({ answer: 'Hello.' }));
  const history = Array.from({ length: 9 }, (_, i) => ({
    from: /** @type {'you' | 'them'} */ (i % 2 ? 'them' : 'you'),
    text: `${i} ${'x'.repeat(700)}`,
  }));
  const answer = await askProxy(
    'https://ask.example.com/ask',
    'q'.repeat(400),
    history,
    holdings,
  );
  assert.deepEqual(answer?.text, ['Hello.']);
  assert.equal(calls.length, 1);
  const [{ url, init }] = calls;
  assert.equal(url, 'https://ask.example.com/ask');
  assert.equal(init.method, 'POST');
  assert.deepEqual(init.headers, { 'Content-Type': 'application/json' });
  assert.equal(init.credentials, 'omit');
  assert.equal(init.redirect, 'error');
  assert.equal(init.referrerPolicy, 'no-referrer');
  const sent = JSON.parse(String(init.body));
  assert.deepEqual(Object.keys(sent), ['question', 'history']);
  assert.equal(sent.question.length, AGREED.question);
  assert.equal(sent.history.length, AGREED.history);
  assert.ok(sent.history[0].text.startsWith('3 '));
  assert.ok(
    sent.history.every(
      (/** @type {{ text: string }} */ said) =>
        said.text.length === AGREED.said,
    ),
  );
});

test('a refusal, a failure, a reply not as agreed, or a window closed first, and there is no answer to show', async (t) => {
  for (const reply of [
    async () => json({ answer: 'Busy.' }, 429),
    async () => json({ answer: 'Spent.' }, 503),
    async () => new Response('<html>Not JSON</html>', { status: 200 }),
    async () => json({ answer: '' }),
    async () => json({ text: 'Hello.' }),
    async () => {
      throw new TypeError('Failed to fetch');
    },
  ]) {
    standInFetch(t, reply);
    assert.equal(
      await askProxy('https://ask.example.com', 'Hi?', [], holdings),
      null,
    );
    t.mock.restoreAll();
  }
  const calls = standInFetch(t, async () => json({ answer: 'Hello.' }));
  const closed = new AbortController();
  closed.abort();
  assert.equal(
    await askProxy('https://ask.example.com', 'Hi?', [], {
      ...holdings,
      signal: closed.signal,
    }),
    null,
  );
  assert.equal(calls.length, 0);
});

test(
  `no answer in ${AGREED.wait / 1000} seconds, and the question is given up`,
  // Without its own time limit the question would wait for ever, and so would this test.
  { timeout: 5_000 },
  async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    standInFetch(
      t,
      (_, init) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          ),
        ),
    );
    const asking = askProxy('https://ask.example.com', 'Hi?', [], holdings);
    t.mock.timers.tick(AGREED.wait - 1);
    await Promise.resolve();
    t.mock.timers.tick(1);
    assert.equal(await asking, null);
  },
);

/**
 * A proxy that keeps to docs/proxy.md, without a model, or one that is careless in the ways named.
 * @param {string} origin The site it answers.
 * @param {{ anyOrigin?: boolean, anyMethod?: boolean, anyBody?: boolean, reply?: unknown, store?: boolean }} [careless]
 */
async function standInProxy(origin, careless = {}) {
  const server = createServer(async (request, response) => {
    const from = request.headers.origin;
    const ours = from === origin || careless.anyOrigin;
    /** @type {Record<string, string>} */
    const cors = ours
      ? {
          'Access-Control-Allow-Origin': careless.anyOrigin ? '*' : origin,
          Vary: 'Origin',
        }
      : {};
    if (request.method === 'OPTIONS') {
      response.writeHead(ours ? 204 : 403, {
        ...cors,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
      });
      response.end();
      return;
    }
    if (request.method !== 'POST' && !careless.anyMethod) {
      response.writeHead(405, { Allow: 'POST, OPTIONS' });
      response.end();
      return;
    }
    if (!ours) {
      response.writeHead(403);
      response.end();
      return;
    }
    let body = '';
    for await (const chunk of request) body += chunk;
    let asked;
    try {
      asked = JSON.parse(body);
    } catch {
      asked = null;
    }
    const history = asked?.history ?? [];
    const fits =
      typeof asked?.question === 'string' &&
      asked.question.trim() !== '' &&
      asked.question.length <= AGREED.question &&
      Array.isArray(history) &&
      history.length <= AGREED.history;
    if (!fits && !careless.anyBody) {
      response.writeHead(400, cors);
      response.end();
      return;
    }
    response.writeHead(200, {
      ...cors,
      'Content-Type': 'application/json; charset=utf-8',
      ...(careless.store ? {} : { 'Cache-Control': 'no-store' }),
    });
    response.end(JSON.stringify(careless.reply ?? { answer: 'A stand-in.' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return {
    url: `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/ask`,
    close: () => server.close(),
  };
}

test('a proxy that keeps to the agreement passes every check of npm run proxy-check', async () => {
  const site = 'https://you.github.io';
  const proxy = await standInProxy(site);
  try {
    const results = await checkProxy(proxy.url, site);
    assert.equal(results.length, 8);
    assert.deepEqual(
      results.filter(({ wrong }) => wrong),
      [],
    );
  } finally {
    proxy.close();
  }
});

test('a careless proxy is told what it did, check by check', async () => {
  const site = 'https://you.github.io';
  for (const [
    careless,
    what,
    wrong,
  ] of /** @type {[object, RegExp, RegExp][]} */ ([
    [{ anyOrigin: true }, /another site/, /lets another site read/],
    [{ anyMethod: true }, /any method/, /answered 400, not 405/],
    [{ anyBody: true }, /not JSON/, /answered 200, not 400/],
    [{ reply: { answer: '' } }, /a question from the site/, /^answer: /],
    [{ store: true }, /a question from the site/, /no-store/],
  ])) {
    const proxy = await standInProxy(site, careless);
    try {
      const failed = (await checkProxy(proxy.url, site)).filter(
        (result) => result.wrong,
      );
      assert.ok(
        failed.some(
          (result) => what.test(result.what) && wrong.test(result.wrong ?? ''),
        ),
        `${JSON.stringify(careless)}: ${JSON.stringify(failed)}`,
      );
    } finally {
      proxy.close();
    }
  }
  const failed = await checkProxy('http://127.0.0.1:9/ask', site);
  assert.ok(failed.every(({ wrong }) => /request failed/.test(wrong ?? '')));
});

test('the numbers the page keeps to are the ones docs/proxy.md gives', async () => {
  const { readFile } = await import('node:fs/promises');
  const brief = (
    await readFile(new URL('../../docs/proxy.md', import.meta.url), 'utf8')
  ).replace(/\s+/g, ' ');
  for (const [what, number] of [
    ['question', `${AGREED.question} characters`],
    ['history', `${AGREED.history} earlier messages`],
    ['said', `${AGREED.said} characters`],
    ['answer', `${AGREED.answer} characters`],
    ['wait', `${AGREED.wait / 1000} seconds`],
  ])
    assert.ok(
      brief.includes(number),
      `docs/proxy.md must say ${number} (${what})`,
    );
});
