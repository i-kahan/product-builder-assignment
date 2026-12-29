import {
  MODEL, PHRASE_SCHEMA, PHRASE_SYSTEM, UNDERSTAND_SCHEMA, UNDERSTAND_SYSTEM,
} from '../lib/prompt.js';

const MAX_INPUT_CHARS = 12000;
const TIMEOUT_MS = 25000;

const TASKS = {
  understand: { system: UNDERSTAND_SYSTEM, schema: UNDERSTAND_SCHEMA, effort: 'low' },
  phrase: { system: PHRASE_SYSTEM, schema: PHRASE_SCHEMA, effort: 'low' },
};

async function callModel({ system, schema, effort }, input) {
  const started = Date.now();
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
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
  if (!response.ok) throw new Error(`Model API ${response.status}: ${body.error?.message}`);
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
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'The AI key is not set up.' });

  for (let attempt = 1; ; attempt += 1) {
    try {
      return res.status(200).json(await callModel(task, input));
    } catch (error) {
      console.error(`Attempt ${attempt} failed:`, error.message);
      if (attempt === 2) return res.status(502).json({ error: 'The assistant is not available right now.' });
    }
  }
}
