import {
  MODEL, PHRASE_SCHEMA, PHRASE_SYSTEM, UNDERSTAND_SCHEMA, UNDERSTAND_SYSTEM,
} from '../lib/prompt.js';

const MAX_INPUT_CHARS = 12000;
const TIMEOUT_MS = 25000;

const VISITOR_KEY = /^sk-ant-[\w-]{10,200}$/;

/** The key was rejected or ran out, so retrying is pointless but another key would work. */
class KeyError extends Error {}

const TASKS = {
  understand: { system: UNDERSTAND_SYSTEM, schema: UNDERSTAND_SCHEMA, effort: 'low' },
  phrase: { system: PHRASE_SYSTEM, schema: PHRASE_SCHEMA, effort: 'low' },
};

async function callModel({ system, schema, effort }, input, apiKey) {
  const started = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2026-10-21',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 4000,
      system,
      messages: [{ role: 'user', content: input }],
      output_config: { effort, format: { type: 'json_schema', schema } },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.json();
  if (!response.ok) {
    const message = `Model API ${response.status}: ${body.error?.message}`;
    const keyProblem = [401, 402, 403].includes(response.status) || /credit balance|usage limit/i.test(message);
    throw keyProblem ? new KeyError(message) : new Error(message);
  }
  if (body.stop_reason !== 'end_turn') throw new Error(`Model stopped early: ${body.stop_reason}`);
  console.log(JSON.stringify({ model: MODEL, ms: Date.now() - started, usage: body.usage }));
  return JSON.parse(body.content.find((block) => block.type === 'text').text);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const task = Object.hasOwn(TASKS, req.body?.task) ? TASKS[req.body.task] : null;
  const input = JSON.stringify(req.body?.input ?? null);
  if (!task || input === 'null') return res.status(400).json({ error: 'Unknown request.' });
  if (input.length > MAX_INPUT_CHARS) return res.status(413).json({ error: 'That message is too long.' });
  const visitorKey = req.headers['x-visitor-key'];
  if (visitorKey && !VISITOR_KEY.test(visitorKey)) {
    return res.status(401).json({ error: 'That does not look like an Anthropic API key.', needsKey: true });
  }
  const apiKey = visitorKey || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(401).json({ error: 'The demo has no AI key.', needsKey: true });

  for (let attempt = 1; ; attempt += 1) {
    try {
      return res.status(200).json(await callModel(task, input, apiKey));
    } catch (error) {
      console.error(`Attempt ${attempt} failed:`, error.message);
      if (error instanceof KeyError) {
        const whose = visitorKey ? 'Your' : 'The demo\'s';
        return res.status(401).json({ error: `${whose} AI key was rejected or has run out.`, needsKey: true });
      }
      if (attempt === 2) return res.status(502).json({ error: 'The assistant is not available right now.' });
    }
  }
}
