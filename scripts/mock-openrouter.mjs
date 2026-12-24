// A small stand-in for OpenRouter, to try the chat without a key and without spending anything.
//
// Run: node scripts/mock-openrouter.mjs
// and put these two lines in .env.local:
//   OPENROUTER_API_KEY=mock
//   OPENROUTER_BASE_URL=http://localhost:4010/api/v1
//
// MOCK_USAGE_USD is what the key has already spent. Set it to 10 to see the budget run out.
// A question about hours, opening or tickets gets sources. "mock cut", "mock busy" and "mock fail"
// in a question stop the reply halfway, answer 429 and answer 500.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));
const events = new Map(read('events').map((e) => [e.id, e]));
const places = new Map(read('places').map((p) => [p.id, p]));

const COST = 0.0005;
let usage = Number(process.env.MOCK_USAGE_USD ?? 0);

/** Recommends from what the prompt really lists, so the ids fit the trip on the page. */
function answer(system, question) {
  const listed = [...system.matchAll(/\[\[add:([a-z0-9-]+)\]\]/g)].map((m) => m[1]);
  const place = places.get(listed.find((id) => places.has(id)));
  const event = events.get(listed.find((id) => events.get(id)?.city === place?.city));
  if (!place) {
    return {
      text: 'Both are lovely, just different.\n\nEarly March is quiet and cool, around 10 degrees, with Easter markets and opera season. Flights were cheaper too.\n\nEarly July is warm, with long evenings and music outdoors, but it is busier and can get hot.\n\nWhich matters more to you: fewer crowds, or warm evenings outside?',
    };
  }
  if (/\b(hours|open|opens|opening|tickets?)\b/i.test(question)) {
    return {
      text: `For ${place.name}, this is what I found: ${place.hoursNote}.\n[[add:${place.id}]]\nPlease check the official site again a few days before, as hours can change.`,
      sources: [
        { url: place.officialUrl ?? place.sourceUrl, title: `${place.name} | Opening hours` },
        { url: place.sourceUrl, title: 'Visitor information' },
      ],
    };
  }
  return {
    text: [
      `I would start with **${place.name}**. ${place.blurb}\n[[add:${place.id}]]`,
      event && `Something special while you are there: ${event.title}. ${event.blurb}\n[[add:${event.id}]]`,
      'For the evening, how about a slow dinner near where you are staying?\n[[idea:Quiet dinner close by|evening|90]]\nOr just a walk to see the lights.\n[[idea:Evening walk to see the lights|evening|?]]',
      'Please double-check the opening hours closer to the day.',
    ].filter(Boolean).join('\n\n'),
  };
}

async function body(req) {
  let text = '';
  for await (const chunk of req.setEncoding('utf8')) text += chunk;
  return JSON.parse(text);
}

function json(res, status, value, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(value));
}

async function complete(req, res) {
  const { messages, models, model } = await body(req);
  const question = messages.at(-1).content;
  if (/mock busy/i.test(question)) return json(res, 429, { error: { code: 429, message: 'Rate limit exceeded' } }, { 'retry-after': '20' });
  if (/mock fail/i.test(question)) return json(res, 500, { error: { code: 500, message: 'Internal error' } });

  const { text, sources = [] } = answer(messages[0].content, question);
  const base = { id: 'gen-mock', object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: models?.[0] ?? model };
  const send = (delta, finish_reason = null, more = {}) =>
    res.write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta, finish_reason }], ...more })}\n\n`);

  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  res.write(': OPENROUTER PROCESSING\n\n');
  await sleep(400);
  // A few letters at a time, so markers arrive in pieces like the real thing.
  const pieces = text.match(/.{1,6}/gsu);
  for (const [i, content] of pieces.entries()) {
    if (res.closed) return;
    if (/mock cut/i.test(question) && i > pieces.length / 2) {
      send({ content: '' }, 'error', { error: { code: 502, message: 'Provider disconnected', metadata: { error_type: 'provider_unavailable' } } });
      return res.end('data: [DONE]\n\n');
    }
    send({ role: 'assistant', content });
    await sleep(20);
  }
  if (sources.length) send({ content: '', annotations: sources.map((s) => ({ type: 'url_citation', url_citation: { ...s, start_index: 0, end_index: 0 } })) });
  usage += COST;
  send({ content: '' }, 'stop');
  send({ content: '' }, 'stop', { usage: { prompt_tokens: 12_000, completion_tokens: 150, total_tokens: 12_150, cost: COST } });
  res.end('data: [DONE]\n\n');
}

const server = createServer(async (req, res) => {
  console.log(req.method, req.url);
  try {
    if (!req.headers.authorization?.startsWith('Bearer ')) return json(res, 401, { error: { code: 401, message: 'No auth credentials found' } });
    if (req.method === 'GET' && req.url === '/api/v1/key') return json(res, 200, { data: { label: 'mock', usage, limit: null, limit_remaining: null } });
    if (req.method === 'POST' && req.url === '/api/v1/chat/completions') return await complete(req, res);
    json(res, 404, { error: { code: 404, message: 'Not found' } });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 400, { error: { code: 400, message: 'Bad request' } });
  }
});

server.listen(4010, 'localhost', () => console.log(`Pretending to be OpenRouter on http://localhost:4010/api/v1, with US$${usage} already spent`));
