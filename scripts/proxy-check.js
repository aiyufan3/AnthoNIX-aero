// Asks a proxy the way the page does, and says whether it keeps to what docs/proxy.md agrees on: for whoever builds
// one, person or agent. One question reaches the model; every other request must be turned away before it does.
//   npm run proxy-check -- <the proxy's address> --origin <the site's origin>
//   such as: npm run proxy-check -- https://ask.example.workers.dev --origin https://you.github.io
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { AGREED, replyProblems } from '../src/proxy.js';

/** A site that is not the proxy's own. */
const ELSEWHERE = 'https://elsewhere.example';

/**
 * @typedef {object} Result
 * @property {string} what What the proxy must do.
 * @property {string | null} wrong What it did instead; null when it did as it must.
 */

/**
 * @param {string} address The proxy's address, as `proxy` in aero.config.js has it.
 * @param {string} origin The site's origin, such as "https://you.github.io".
 * @param {typeof fetch} [send]
 * @returns {Promise<Result[]>}
 */
export async function checkProxy(address, origin, send = fetch) {
  /** @type {Result[]} */
  const results = [];
  /** @param {string} what @param {() => Promise<string | undefined>} run */
  const check = async (what, run) => {
    try {
      results.push({ what, wrong: (await run()) ?? null });
    } catch (error) {
      results.push({
        what,
        wrong: `the request failed: ${error instanceof Error ? error.message : error}`,
      });
    }
  };
  /** @param {string} body @param {string} [from] */
  const post = (body, from = origin) =>
    send(address, {
      method: 'POST',
      headers: { Origin: from, 'Content-Type': 'application/json' },
      body,
      redirect: 'manual',
    });
  /** @param {Response} response */
  const allowed = (response) =>
    response.headers.get('access-control-allow-origin');
  /** @param {Response} response @param {number} status */
  const not = (response, status) =>
    response.status === status
      ? undefined
      : `it answered ${response.status}, not ${status}`;
  const question = (
    /** @type {string} */ text,
    history = /** @type {unknown[]} */ ([]),
  ) => JSON.stringify({ question: text, history });

  await check('answers the preflight the page sends first', async () => {
    const response = await send(address, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
      redirect: 'manual',
    });
    if (response.status < 200 || response.status > 299)
      return `it answered ${response.status}, not 204`;
    if (allowed(response) !== origin)
      return `Access-Control-Allow-Origin is ${allowed(response) ?? 'missing'}, not ${origin}`;
    if (
      !/\bPOST\b/i.test(
        response.headers.get('access-control-allow-methods') ?? '',
      )
    )
      return 'Access-Control-Allow-Methods leaves out POST';
    if (
      !/\bcontent-type\b/i.test(
        response.headers.get('access-control-allow-headers') ?? '',
      )
    )
      return 'Access-Control-Allow-Headers leaves out Content-Type';
    return undefined;
  });

  await check('answers a question from the site, as agreed', async () => {
    const response = await post(question('Who are you?'));
    if (response.status !== 200) return not(response, 200);
    if (allowed(response) !== origin)
      return `Access-Control-Allow-Origin is ${allowed(response) ?? 'missing'}, not ${origin}`;
    if (
      !/^application\/json\b/i.test(response.headers.get('content-type') ?? '')
    )
      return 'its Content-Type is not application/json';
    if (!/\bno-store\b/i.test(response.headers.get('cache-control') ?? ''))
      return 'its Cache-Control does not say no-store';
    let reply;
    try {
      reply = await response.json();
    } catch {
      return 'what it sent is not JSON';
    }
    const problems = replyProblems(reply);
    return problems.length ? problems.join('; ') : undefined;
  });

  await check('turns another site away', async () => {
    const response = await post(question('Who are you?'), ELSEWHERE);
    if ([ELSEWHERE, '*'].includes(allowed(response) ?? ''))
      return 'it lets another site read its answer';
    return not(response, 403);
  });

  await check('turns away any method but POST and OPTIONS', async () =>
    not(
      await send(address, { headers: { Origin: origin }, redirect: 'manual' }),
      405,
    ),
  );

  await check('turns away what is not JSON', async () =>
    not(await post('Who are you?'), 400),
  );

  await check('turns away a question with no text', async () =>
    not(await post(question('   ')), 400),
  );

  await check(
    `turns away a question longer than ${AGREED.question} characters`,
    async () => not(await post(question('a'.repeat(AGREED.question + 1))), 400),
  );

  await check(
    `turns away more than ${AGREED.history} earlier messages`,
    async () =>
      not(
        await post(
          question(
            'And then?',
            Array.from({ length: AGREED.history + 1 }, (_, i) => ({
              from: i % 2 ? 'them' : 'you',
              text: 'Hello',
            })),
          ),
        ),
        400,
      ),
  );

  return results;
}

const started = process.argv[1] && realpathSync(process.argv[1]);
if (started === realpathSync(fileURLToPath(import.meta.url))) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { origin: { type: 'string' } },
  });
  const [address] = positionals;
  if (!address || !values.origin) {
    console.error(
      'Name the proxy and the site it answers: npm run proxy-check -- https://ask.example.workers.dev --origin https://you.github.io',
    );
    process.exit(2);
  }
  const results = await checkProxy(address, new URL(values.origin).origin);
  for (const { what, wrong } of results)
    console.log(wrong ? `✗ ${what}: ${wrong}` : `✓ ${what}`);
  const held = results.filter(({ wrong }) => !wrong).length;
  console.log(
    `${held} of ${results.length} hold. docs/proxy.md says what each one asks.`,
  );
  if (held < results.length) process.exit(1);
}
