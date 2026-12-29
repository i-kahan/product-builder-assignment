import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkPrice, decide, isAfterHours, israelTime, shouldReplace } from '../public/rules.js';

const rules = {
  cap: 500,
  urgentCap: 1500,
  hours: { start: 8, end: 20 },
  clauses: [
    { id: 'systems', payer: 'landlord', text: 'Pipes' },
    { id: 'bulbs', payer: 'tenant', text: 'Bulbs' },
  ],
  contacts: { plumbing: { name: 'Yossi' }, general: { name: 'Avi' } },
};
const DAY = { day: 2, hour: 11 };
const NIGHT = { day: 2, hour: 23 };
const report = (extra) => ({
  category: 'plumbing', urgent: false, source: 'apartment', clauseId: 'systems', repeat: false, ...extra,
});

test('a routine landlord repair is approved up to the normal cap', () => {
  const result = decide(report(), rules, DAY);
  assert.equal(result.type, 'approved');
  assert.equal(result.cap, 500);
  assert.equal(result.contact.name, 'Yossi');
  assert.equal(result.afterHours, false);
});

test('a routine repair at night is approved but marked after hours', () => {
  const result = decide(report(), rules, NIGHT);
  assert.equal(result.type, 'approved');
  assert.equal(result.cap, 500);
  assert.equal(result.afterHours, true);
});

test('an urgent repair uses the urgent cap at any hour, even if repeated or not in the contract', () => {
  for (const now of [DAY, NIGHT]) {
    const result = decide(report({ urgent: true, repeat: true, clauseId: null }), rules, now);
    assert.equal(result.type, 'urgent');
    assert.equal(result.cap, 1500);
  }
});

test('the tenant pays for what the contract gives them, urgent or not', () => {
  for (const urgent of [true, false]) {
    const result = decide(report({ clauseId: 'bulbs', urgent }), rules, DAY);
    assert.equal(result.type, 'tenant');
    assert.equal(result.cap, 0);
  }
});

test('a building fault goes to the committee with no spending approved', () => {
  const result = decide(report({ source: 'building', urgent: true }), rules, DAY);
  assert.equal(result.type, 'committee');
  assert.equal(result.cap, 0);
});

test('a leak from a neighbour is covered when urgent and asked about when not', () => {
  assert.equal(decide(report({ source: 'neighbour', urgent: true }), rules, NIGHT).type, 'urgent');
  assert.equal(decide(report({ source: 'neighbour' }), rules, DAY).type, 'landlord');
});

test('repeat faults and unclear contracts go to the landlord', () => {
  assert.equal(decide(report({ repeat: true }), rules, DAY).type, 'landlord');
  assert.equal(decide(report({ clauseId: null }), rules, DAY).type, 'landlord');
  assert.equal(decide(report({ clauseId: 'made-up' }), rules, DAY).type, 'landlord');
});

test('changing who pays changes the decision', () => {
  const changed = structuredClone(rules);
  changed.clauses[1].payer = 'landlord';
  assert.equal(decide(report({ clauseId: 'bulbs' }), changed, DAY).type, 'approved');
});

test('an unknown category falls back to the general contact', () => {
  assert.equal(decide(report({ category: 'roof' }), rules, DAY).contact.name, 'Avi');
});

test('prices are checked against the cap', () => {
  assert.equal(checkPrice(500, 500), 'ok');
  assert.equal(checkPrice(500.5, 500), 'over');
  for (const bad of [0, -5, NaN, Infinity]) assert.equal(checkPrice(bad, 500), 'invalid');
});

test('after hours covers nights, Friday and Saturday', () => {
  const hours = { start: 8, end: 20 };
  assert.equal(isAfterHours(0, 8, hours), false);
  assert.equal(isAfterHours(0, 20, hours), true);
  assert.equal(isAfterHours(5, 11, hours), true);
  assert.equal(isAfterHours(6, 11, hours), true);
});

test('time is read in Israel, not in the browser timezone', () => {
  assert.deepEqual(israelTime(new Date('2026-12-29T22:30:00Z')), { day: 3, hour: 0 });
});

test('new facts replace a decision', () => {
  const is = (type) => ({ type });
  assert.equal(shouldReplace(is('approved'), is('tenant'), false), true);
  assert.equal(shouldReplace(is('tenant'), is('approved'), false), true);
  assert.equal(shouldReplace(is('approved'), is('approved'), false), false);
});

test('an answer from the landlord is only replaced by an emergency', () => {
  assert.equal(shouldReplace({ type: 'landlord' }, { type: 'tenant' }, true), false);
  assert.equal(shouldReplace({ type: 'landlord' }, { type: 'urgent' }, true), true);
});

test('an urgent approval is not taken back, unless the tenant has to pay', () => {
  assert.equal(shouldReplace({ type: 'urgent' }, { type: 'approved' }, false), false);
  assert.equal(shouldReplace({ type: 'urgent' }, { type: 'tenant' }, false), true);
});
