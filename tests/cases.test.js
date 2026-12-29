import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ANSWERS, REIMBURSED, answerCase, historyLines } from '../public/cases.js';
import { SAMPLE_CASES, SAMPLE_HISTORY } from '../public/sample.js';

const repair = (extra) => ({
  id: 'a', when: 'May', apartment: 'Herzl 12', title: 'Drain blocked', outcome: 'cleaned', cost: 300, status: 'done', question: null, ...extra,
});

test('history has only closed repairs from the same apartment', () => {
  const cases = [repair(), repair({ status: 'open' }), repair({ status: 'ask' }), repair({ apartment: 'Bialik 5' })];
  assert.deepEqual(historyLines(cases, 'Herzl 12'), ['May: Drain blocked, cleaned, ₪300']);
  assert.deepEqual(historyLines([], 'Herzl 12'), []);
});

test('the sample history keeps the two boiler patches and the drain', () => {
  assert.equal(SAMPLE_HISTORY.length, 3);
  assert.equal(SAMPLE_HISTORY.filter((line) => line.includes('oiler leak')).length, 2);
});

test('answering closes the question and leaves the sample data unchanged', () => {
  const before = structuredClone(SAMPLE_CASES);
  for (const item of SAMPLE_CASES.filter((sample) => sample.question)) {
    for (const answer of ANSWERS[item.question]) {
      const result = answerCase(item, answer);
      assert.equal(result.question, null);
      assert.notEqual(result.status, 'ask');
      assert.equal(result.cost, item.cost);
    }
  }
  assert.deepEqual(SAMPLE_CASES, before);
});

test('a reimbursed repair is closed, keeps its cost and joins the history', () => {
  const paid = answerCase(repair({ status: 'pay', cost: 350 }), REIMBURSED);
  assert.equal(paid.status, 'done');
  assert.deepEqual(historyLines([paid], 'Herzl 12'), ['May: Drain blocked, Fixed and reimbursed, ₪350']);
});

test('a sample repair needs the landlord exactly when it has a question', () => {
  for (const item of SAMPLE_CASES) assert.equal(item.status === 'ask', item.question !== null);
});
