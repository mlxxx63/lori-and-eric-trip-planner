import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseReply } from './reply';

const KEY = 'sk-or-test-secret';
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('OPENROUTER_API_KEY', KEY);
  vi.stubEnv('OPENROUTER_BASE_URL', 'http://mock.test/api/v1');
  vi.stubEnv('CHAT_BUDGET_USD', '10');
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  // Whatever went wrong, the log never holds the key or what OpenRouter said about it.
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|private/);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const event = (data: unknown) => `data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`;
const say = (content: string) => event({ choices: [{ index: 0, delta: { content }, finish_reason: null }] });
const HELLO = [say('Hello '), say('Lori.'), event({ choices: [{ index: 0, delta: { content: '' }, finish_reason: 'stop' }], usage: { cost: 0.0004 } }), event('[DONE]')];

/** Stands in for OpenRouter: what the key has spent, and what the model answers. */
function openrouter({ usage = 0 as unknown, reply = () => new Response(HELLO.join('')) as Response | Promise<Response> } = {}) {
  const asked = { key: 0, model: 0, signals: [] as AbortSignal[], bodies: [] as { messages: { content: string }[] }[] };
  vi.stubGlobal('fetch', async (address: string, init: RequestInit) => {
    if (address.endsWith('/key')) {
      asked.key++;
      if (usage instanceof Error) throw usage;
      return Response.json({ data: { usage, message: 'private' } });
    }
    asked.model++;
    asked.signals.push(init.signal!);
    asked.bodies.push(JSON.parse(init.body as string));
    return reply();
  });
  return asked;
}

const route = () => import('@/app/api/chat/route');
const context = { date: '2027-03-11', route: { start: '2027-03-09', legs: [{ city: 'budapest', nights: 5 }], updatedAt: 1 }, items: [] };

async function post({ body = { messages: [{ role: 'user', content: 'Hi' }], context } as unknown, headers = {}, signal }: { body?: unknown; headers?: Record<string, string>; signal?: AbortSignal } = {}) {
  const { POST } = await route();
  return POST(
    new Request('https://trip.example/api/chat', {
      method: 'POST',
      headers: { host: 'trip.example', origin: 'https://trip.example', 'x-forwarded-for': '203.0.113.7', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal,
    }),
  );
}
/** The error as the page sees it. Its body must hold the code and not a word more. */
async function problem(res: Response) {
  expect(res.headers.get('cache-control')).toContain('no-store');
  const body = (await res.json()) as { error: string };
  expect(Object.keys(body)).toEqual(['error']);
  return `${res.status} ${body.error}`;
}

describe('POST /api/chat', () => {
  it('streams the reply as plain text, sources last', async () => {
    const note = { type: 'url_citation', url_citation: { url: 'https://parlament.hu/', title: 'Parliament' } };
    const asked = openrouter({
      reply: () =>
        new Response([say('Open '), say('until 4.'), event({ choices: [{ index: 0, delta: { annotations: [note] }, finish_reason: 'stop' }] }), event('[DONE]')].join('')),
    });
    const res = await post();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(parseReply(await res.text(), () => false)).toEqual([
      { type: 'text', text: 'Open until 4.\n\n' },
      { type: 'source', title: 'Parliament', url: 'https://parlament.hu/' },
    ]);
    expect(asked.bodies[0].messages.at(-1)).toEqual({ role: 'user', content: 'Hi' });
  });

  it('sends words on while the rest is still being written', async () => {
    let finish = () => {};
    openrouter({
      reply: () =>
        new Response(
          new ReadableStream({
            start(controller) {
              const write = (s: string) => controller.enqueue(new TextEncoder().encode(s));
              write(HELLO[0]);
              finish = () => {
                HELLO.slice(1).forEach(write);
                controller.close();
              };
            },
          }),
        ),
    });
    const reader = (await post()).body!.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader.read()).value).toBe('Hello ');
    finish();
    expect((await reader.read()).value).toBe('Lori.');
    expect((await reader.read()).done).toBe(true);
  });

  it.each([
    ['another website', { headers: { origin: 'https://evil.example' } }, '403 wrong-origin'],
    ['a script with no origin', { headers: { origin: '' } }, '403 wrong-origin'],
    ['nonsense', { body: 'hello' }, '400 bad-request'],
    ['a question that is too long', { body: { messages: [{ role: 'user', content: 'x'.repeat(2001) }], context } }, '400 bad-request'],
  ])('refuses %s without asking OpenRouter anything', async (_, request, expected) => {
    const asked = openrouter();
    expect(await problem(await post(request as Parameters<typeof post>[0]))).toBe(expected);
    expect(asked).toMatchObject({ key: 0, model: 0 });
  });

  it('says so when there is no key', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', ' ');
    const asked = openrouter();
    expect(await problem(await post())).toBe('503 not-configured');
    expect(asked).toMatchObject({ key: 0, model: 0 });
  });

  it.each([
    ['is reached', 10, '402 budget-spent'],
    ['is passed', 10.4, '402 budget-spent'],
    ['cannot be read', new Error('private: Bearer sk-or-test-secret'), '502 upstream'],
    ['comes back as nonsense', 'private', '502 upstream'],
  ])('spends nothing when the budget %s', async (_, usage, expected) => {
    const asked = openrouter({ usage });
    expect(await problem(await post())).toBe(expected);
    expect(asked.model).toBe(0);
  });

  it('keeps a burst from running past the budget', async () => {
    const asked = openrouter({ usage: 9.99, reply: () => new Promise<Response>((resolve) => setTimeout(() => resolve(new Response(HELLO.join(''))), 20)) });
    const answers = await Promise.all(Array.from({ length: 40 }, (_, i) => post({ headers: { 'x-forwarded-for': `203.0.113.${i}` } })));
    expect(asked).toMatchObject({ key: 1, model: 1 });
    const refused = answers.filter((res) => res.status !== 200);
    expect(refused).toHaveLength(39);
    expect(refused[0].headers.get('retry-after')).toBe('60');
    expect(await problem(refused[0])).toBe('429 slow-down');
  });

  it('gives the money back after a reply, so the next one can go ahead', async () => {
    const asked = openrouter({ usage: 9.99 });
    for (let i = 0; i < 5; i++) expect(await (await post()).text()).toBe('Hello Lori.');
    expect(asked.model).toBe(5);
  });

  it('asks one eager visitor to wait, but not the others', async () => {
    openrouter();
    for (let i = 0; i < 15; i++) expect((await post()).status).toBe(200);
    const res = await post();
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(50);
    expect(await problem(res)).toBe('429 slow-down');
    expect((await post({ headers: { 'x-forwarded-for': '198.51.100.1' } })).status).toBe(200);
  });

  it.each([
    ['refuses', () => Response.json({ error: { message: 'private' } }, { status: 500 }), '502 upstream'],
    ['is out of reach', () => Promise.reject(new TypeError('private: Bearer sk-or-test-secret')), '502 upstream'],
    ['fails after its 200', () => new Response(event({ error: { code: 429, message: 'private' }, choices: [] })), '429 slow-down'],
    ['says nothing at all', () => new Response(event('[DONE]')), '502 upstream'],
  ])('still answers with a clear error when the model %s', async (_, reply, expected) => {
    openrouter({ reply });
    expect(await problem(await post())).toBe(expected);
  });

  it('stops the model when they close the chat', async () => {
    const endless = () =>
      new Response(
        new ReadableStream({
          async pull(controller) {
            await new Promise((r) => setTimeout(r, 1));
            controller.enqueue(new TextEncoder().encode(say('and ')));
          },
        }),
      );
    const asked = openrouter({ reply: endless });
    const res = await post();
    await res.body!.cancel();
    expect(asked.signals[0].aborted).toBe(true);

    const visit = new AbortController();
    await post({ signal: visit.signal });
    expect(asked.signals[1].aborted).toBe(false);
    visit.abort();
    expect(asked.signals[1].aborted).toBe(true);
  });
});

describe('GET /api/chat', () => {
  const get = async () => (await (await route()).GET()).json();

  it('says whether the chat can answer, and nothing about money', async () => {
    openrouter({ usage: 3 });
    expect(await get()).toEqual({ ready: true, reason: null });
  });
  it('says when the budget is spent', async () => {
    openrouter({ usage: 10 });
    expect(await get()).toEqual({ ready: false, reason: 'budget-spent' });
  });
  it('says when there is no key', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', '');
    expect(await get()).toEqual({ ready: false, reason: 'not-configured' });
  });
  it('is not ready while OpenRouter is out of reach', async () => {
    openrouter({ usage: new Error('private') });
    expect(await get()).toEqual({ ready: false, reason: null });
  });
});
