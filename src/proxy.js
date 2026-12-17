// Answers from a language model, through a proxy that the owner deploys: docs/proxy.md says what it must do. The
// page sends the question and the conversation so far, and shows as text what comes back. A refusal, a failure, a
// reply that is not as agreed, or nothing in time, and the window answers from the desktop instead: a proxy that
// fails never breaks the page. The page holds no key, and nothing here needs one.

/** @typedef {import('./answers.js').Answer} Answer */
/** @typedef {import('./answers.js').Block} Block */
/** @typedef {import('./types.js').Link} Link */

/**
 * One message of the conversation so far.
 * @typedef {object} Said
 * @property {'you' | 'them'} from
 * @property {string} text
 */

/**
 * What the desktop has, which is all a reply may point to.
 * @typedef {object} Holdings
 * @property {string[]} windows The ids of the windows in the configuration.
 * @property {Link[]} links The links of the content, each with its own label.
 */

/** What the page and a proxy agree on. docs/proxy.md gives the same numbers. */
export const AGREED = Object.freeze({
  /** The most characters of a question; the line to ask on holds no more. */
  question: 300,
  /** The most earlier messages that go with a question, the oldest first. */
  history: 6,
  /** The most characters of each of them. */
  said: 600,
  /** The most characters of an answer. */
  answer: 2000,
  /** How long the page waits for an answer, in milliseconds. */
  wait: 12_000,
});

/** @param {unknown} value @returns {value is string[]} */
const isTexts = (value) =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * What is wrong with a proxy's reply, field by field; nothing when it is as agreed. Fields it does not know are left
 * alone.
 * @param {unknown} reply The JSON the proxy sent.
 * @returns {string[]}
 */
export function replyProblems(reply) {
  if (typeof reply !== 'object' || reply === null || Array.isArray(reply))
    return ['the reply must be a JSON object'];
  const { answer, open, links, known } =
    /** @type {Record<string, unknown>} */ (reply);
  /** @type {string[]} */
  const problems = [];
  if (typeof answer !== 'string' || !answer.trim())
    problems.push('answer: must be some text');
  else if (answer.length > AGREED.answer)
    problems.push(`answer: must be at most ${AGREED.answer} characters`);
  if (open !== undefined && !isTexts(open))
    problems.push('open: must be a list of window ids');
  if (links !== undefined && !isTexts(links))
    problems.push('links: must be a list of addresses');
  if (known !== undefined && typeof known !== 'boolean')
    problems.push('known: must be true or false');
  return problems;
}

/** A line that is an item of a list: "- ", "* ", "• ", or a number and "." or ")". */
const ITEM = /^(?:[-*•]|\d{1,2}[.)])\s+/;

/**
 * Plain text as the blocks an answer is shown in: a blank line between paragraphs, and lines that begin with "- " a
 * list, wherever they come. Nothing in it is markup.
 * @param {string} text
 * @returns {Block[]}
 */
export function blocksOf(text) {
  /** @type {Block[]} */
  const blocks = [];
  for (const part of text.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    /** @type {string[]} */
    let words = [];
    /** @type {string[]} */
    let items = [];
    const end = () => {
      if (words.length) blocks.push(words.join(' '));
      if (items.length) blocks.push({ list: items });
      words = [];
      items = [];
    };
    for (const line of part.split('\n')) {
      const said = line.trim();
      if (!said) continue;
      const item = ITEM.test(said);
      // A run of lines ends where a line of the other kind begins.
      if (item ? words.length : items.length) end();
      if (item) items.push(said.replace(ITEM, ''));
      else words.push(said);
    }
    end();
  }
  return blocks;
}

/**
 * A reply as an answer of the window's own kind, pointing only to windows and links the desktop has: the content's
 * links keep their own labels, and anything else a reply names is left out.
 * @param {unknown} reply
 * @param {Holdings} holdings
 * @returns {Answer | null} Null for a reply that is not as agreed.
 */
export function answerOf(reply, { windows, links }) {
  if (replyProblems(reply).length) return null;
  const {
    answer,
    open = [],
    links: hrefs = [],
    known = true,
  } = /** @type {{ answer: string, open?: string[], links?: string[], known?: boolean }} */ (
    reply
  );
  const seen = new Set();
  return {
    text: blocksOf(answer),
    links: links.filter(
      ({ href }) => hrefs.includes(href) && !seen.has(href) && seen.add(href),
    ),
    open: [...new Set(open)].filter((id) => windows.includes(id)),
    known,
    suggest: !known,
  };
}

/**
 * The plain text of an answer, as it goes back with the next question.
 * @param {Answer} answer
 */
export const textOf = (answer) =>
  answer.text
    .map((block) =>
      typeof block === 'string'
        ? block
        : 'quote' in block
          ? block.quote
          : block.list.map((item) => `- ${item}`).join('\n'),
    )
    .join('\n\n');

/**
 * Asks the proxy. It never throws: it gives the answer, or null when there is none to show.
 * @param {string} address
 * @param {string} question
 * @param {Said[]} history The conversation so far, the oldest first.
 * @param {Holdings & { signal?: AbortSignal }} holdings The signal stops it, as closing the window does.
 * @returns {Promise<Answer | null>}
 */
export async function askProxy(address, question, history, holdings) {
  const { signal } = holdings;
  if (signal?.aborted) return null;
  const stop = new AbortController();
  const quit = () => stop.abort();
  const timer = setTimeout(quit, AGREED.wait);
  signal?.addEventListener('abort', quit);
  try {
    const response = await fetch(address, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: question.slice(0, AGREED.question),
        history: history.slice(-AGREED.history).map(({ from, text }) => ({
          from,
          text: text.slice(0, AGREED.said),
        })),
      }),
      // A proxy has no business with cookies, the page it was asked from, or a way round its address.
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: stop.signal,
    });
    if (response.status !== 200) return null;
    return answerOf(await response.json(), holdings);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', quit);
  }
}
