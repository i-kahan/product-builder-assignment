import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import handler from '../api/chat.js';

const VISITOR = 'sk-ant-visitor-key-123';
const realFetch = globalThis.fetch;
const realKey = process.env.ANTHROPIC_API_KEY;
let sentKeys;

function modelAnswers(status, body) {
  globalThis.fetch = async (url, options) => {
    sentKeys.push(options.headers['x-api-key']);
    return new Response(JSON.stringify(body), { status });
  };
}

const OK = { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"message":"hi"}' }] };

async function call(headers = {}) {
  const res = {
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; return this; },
  };
  await handler({ method: 'POST', headers, body: { task: 'phrase', input: { message: 'hi' } } }, res);
  return res;
}

beforeEach(() => { sentKeys = []; process.env.ANTHROPIC_API_KEY = 'demo-key'; });
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = realKey;
});

test('uses the demo key by default and the visitor key when given', async () => {
  modelAnswers(200, OK);
  assert.equal((await call()).code, 200);
  assert.equal((await call({ 'x-visitor-key': VISITOR })).code, 200);
  assert.deepEqual(sentKeys, ['demo-key', VISITOR]);
});

test('a visitor key works when there is no demo key', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  modelAnswers(200, OK);
  assert.equal((await call({ 'x-visitor-key': VISITOR })).code, 200);
  assert.equal((await call()).data.needsKey, true);
});

test('a rejected visitor key asks for another one and never falls back to the demo key', async () => {
  modelAnswers(401, { error: { message: 'invalid x-api-key' } });
  const res = await call({ 'x-visitor-key': VISITOR });
  assert.equal(res.data.needsKey, true);
  assert.deepEqual(sentKeys, [VISITOR]);
});

test('a demo key that ran out of budget asks for a key', async () => {
  modelAnswers(400, { error: { message: 'You have reached your specified API usage limits.' } });
  assert.equal((await call()).data.needsKey, true);
});

test('a malformed key is refused without calling the model', async () => {
  modelAnswers(200, OK);
  assert.equal((await call({ 'x-visitor-key': 'hello' })).code, 401);
  assert.deepEqual(sentKeys, []);
});

test('an outage is not reported as a key problem', async () => {
  modelAnswers(529, { error: { message: 'Overloaded' } });
  const res = await call();
  assert.equal(res.code, 502);
  assert.equal(res.data.needsKey, undefined);
});
