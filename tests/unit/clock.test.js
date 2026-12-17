import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handsAt, monthPage, weekStart } from '../../src/clock.js';

/** @param {Date} day */
const ymd = (day) =>
  `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

test('a month page starts on the first day of the week that holds the 1st, and ends on the last', () => {
  const sunday = monthPage(2026, 11, 0);
  assert.equal(sunday.length, 6);
  assert.equal(ymd(sunday[0][0]), '2026-11-29');
  assert.equal(ymd(sunday.at(-1)?.at(-1) ?? new Date()), '2027-01-09');
  const monday = monthPage(2026, 11, 1);
  assert.equal(ymd(monday[0][0]), '2026-11-30');
  assert.ok(monday.every((week) => week.length === 7));
  // Always six rows, so that the page keeps its height: a February of four weeks still has six.
  const tight = monthPage(2026, 1, 0);
  assert.equal(tight.length, 6);
  assert.equal(ymd(tight[0][0]), '2026-02-01');
  assert.equal(ymd(tight[5][6]), '2026-03-14');
  // A week that starts on Saturday.
  assert.equal(ymd(monthPage(2026, 11, 6)[0][0]), '2026-11-28');
});

test('the hands point where a clock points', () => {
  assert.deepEqual(handsAt(new Date(2026, 11, 16, 9, 41, 30)), {
    hour: 290.75,
    minute: 249,
    second: 180,
  });
  assert.deepEqual(handsAt(new Date(2026, 11, 16, 12, 0, 0)), {
    hour: 0,
    minute: 0,
    second: 0,
  });
});

test('the week starts where the language starts it', () => {
  assert.equal(weekStart('en-US'), 0);
  assert.equal(weekStart('en-GB'), 1);
  assert.equal(weekStart('de'), 1);
  assert.equal(weekStart('ar-EG'), 6, 'a week that starts on Saturday');
  assert.equal(weekStart('not a language'), 0);
});
