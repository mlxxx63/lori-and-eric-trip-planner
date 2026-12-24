import { ChatError, MAX_PRICE, MAX_REPLY_TOKENS, MAX_SEARCHES, apiKey, baseUrl, budgetUsd, models } from './config';
import { sourceMarker } from './reply';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// No HTTP-Referer: OpenRouter would list the site publicly because of it.
const headers = () => ({ authorization: `Bearer ${apiKey()}`, 'content-type': 'application/json' });

const requestBody = (messages: ChatMessage[]) => ({
  models: models(),
  messages,
  stream: true,
  // The docs prefer max_completion_tokens, but few of this model's providers list it and all list this.
  max_tokens: MAX_REPLY_TOKENS,
  temperature: 0.5,
  // This model thinks at high effort unless told not to, and they would pay and wait for it.
  reasoning: { effort: 'none' },
  // The chat says when they are away from home, so only providers that do not keep it.
  provider: { max_price: MAX_PRICE, data_collection: 'deny' },
  tools: [
    {
      type: 'openrouter:web_search',
      // A search with the default engine is US$0.007, far more than the reply around it. This one is US$0.001.
      parameters: { engine: 'parallel', mode: 'fast', max_results: 4, max_characters: 1_200, max_uses: MAX_SEARCHES },
    },
  ],
  // max_tool_calls, the simpler way to say this, is only documented for the Responses API.
  stop_server_tools_when: [{ type: 'step_count_is', step_count: MAX_SEARCHES }],
});

/** Only what every provider understands, for the day OpenRouter turns down one of the settings above. No web search. */
const plainBody = (messages: ChatMessage[]) => ({
  models: models(),
  messages,
  stream: true,
  max_tokens: MAX_REPLY_TOKENS,
  reasoning: { enabled: false },
  provider: { sort: 'price', data_collection: 'deny' },
});

/** OpenRouter did not like the request itself, so asking the same way again would not help. */
class TurnedDown extends ChatError {}

interface Reason {
  limit_source?: unknown;
  error_type?: unknown;
}

/** Logs the typed code for whoever runs the site. The visitor only ever sees ours. */
function problem(status: number, why: Reason | undefined, retryAfter = 0) {
  const source = String(why?.limit_source ?? '');
  console.error('[chat] OpenRouter said', status, source || String(why?.error_type ?? ''));
  // This 402 only means several replies at once on a small balance, and passes by itself.
  if (status === 429 || source === 'openrouter_in_flight_budget') return new ChatError('slow-down', retryAfter || 30);
  if (status === 402 || (status === 403 && /key_limit|budget/.test(source))) return new ChatError('budget-spent');
  return status === 400 || status === 404 ? new TurnedDown('upstream') : new ChatError('upstream');
}

async function refusal(res: Response) {
  const body = (await res.json().catch(() => null)) as { error?: { metadata?: Reason } } | null;
  return problem(res.status, body?.error?.metadata, Number(res.headers.get('retry-after')) || 0);
}

/** US dollars this key may still spend: what is left of our budget, or of the key's own limit if that is less. */
export async function readDollarsLeft(): Promise<number> {
  const res = await fetch(`${baseUrl()}/key`, { headers: headers(), cache: 'no-store', signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw await refusal(res);
  const { data } = (await res.json()) as { data?: { usage?: unknown; limit_remaining?: unknown } };
  if (typeof data?.usage !== 'number' || !Number.isFinite(data.usage)) throw new ChatError('upstream');
  const keyLeft = typeof data.limit_remaining === 'number' ? data.limit_remaining : Infinity;
  return Math.min(budgetUsd() - data.usage, keyLeft);
}

interface Citation {
  url?: string;
  title?: string | null;
  /** Read during the search but not used in the answer. */
  uncited?: boolean;
}
interface Part {
  content?: string | null;
  tool_calls?: unknown;
  annotations?: { url_citation?: Citation; web_search_citation?: Citation }[];
}
interface Chunk {
  error?: { code?: unknown; metadata?: Reason };
  usage?: { cost?: number | null } | null;
  choices?: { delta?: Part; message?: Part; finish_reason?: string | null }[];
}

/** The events of the stream. Other lines are comments that keep the connection open. */
async function* chunks(body: NonNullable<Response['body']>): AsyncGenerator<Chunk> {
  let rest = '';
  for await (const text of body.pipeThrough(new TextDecoderStream())) {
    const lines = (rest + text).split(/\r?\n/);
    rest = lines.pop()!;
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (data === '[DONE]') return;
      if (data) yield JSON.parse(data) as Chunk;
    }
  }
}

/**
 * Drops source markers the model writes itself, or copies from a web page: a source button must
 * mean a real search result. Text waits only while a marker is still open.
 */
function sourceFilter() {
  let held = '';
  return (text: string, isLast = false) => {
    held += text;
    const open = isLast ? -1 : held.search(/\[(\[[^\]\n]*\]?)?$/);
    const ready = open < 0 ? held : held.slice(0, open);
    held = held.slice(ready.length);
    // A space, because with nothing in between the pieces around it could join into a new marker.
    return ready.replace(/\[{2,}\s*source\s*:[^\]\n]*\]*/gi, ' ');
  };
}

const CUT_OFF = '(Sorry, I got cut off there. Ask me to carry on and I will.)';

/**
 * The reply as it is written, then its sources. It only throws before the first text. After that
 * the page already has part of the answer, so trouble ends it with a plain sentence.
 */
export async function* streamReply(
  messages: ChatMessage[],
  signal: AbortSignal,
  onCost: (usd: number) => void,
): AsyncGenerator<string, void, void> {
  try {
    yield* attempt(requestBody(messages), signal, onCost);
  } catch (error) {
    if (!(error instanceof TurnedDown)) throw error;
    yield* attempt(plainBody(messages), signal, onCost);
  }
}

async function* attempt(request: object, signal: AbortSignal, onCost: (usd: number) => void): AsyncGenerator<string, void, void> {
  const res = await fetch(`${baseUrl()}/chat/completions`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(request),
    signal,
  });
  if (!res.ok || !res.body) {
    onCost(0);
    throw await refusal(res);
  }

  const filter = sourceFilter();
  const found = new Map<string, Citation>();
  let started = false;
  let searched = false;
  let tail = '';
  let finish: string | null | undefined;
  try {
    for await (const chunk of chunks(res.body)) {
      if (typeof chunk.usage?.cost === 'number') onCost(chunk.usage.cost);
      // The 200 comes before any provider has answered, so even "nobody could" arrives in here.
      if (chunk.error) throw problem(Number(chunk.error.code), chunk.error.metadata);
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      const { delta, message } = choice;
      finish = choice.finish_reason ?? finish;
      if (delta?.tool_calls || choice.finish_reason === 'tool_calls') searched = true;
      // The docs only show citations on a finished message, not where a stream puts them.
      for (const note of [...(delta?.annotations ?? []), ...(message?.annotations ?? [])]) {
        const citation = note.url_citation ?? note.web_search_citation;
        if (!citation?.url || !/^https?:\/\//i.test(citation.url) || !URL.canParse(citation.url)) continue;
        if (!citation.uncited || !found.has(citation.url)) found.set(citation.url, citation);
      }
      let text = filter(delta?.content ?? '');
      if (!started) text = text.trimStart();
      if (!text) continue;
      // Words from before and after a search arrive as one run.
      // A search can also go by unannounced, leaving "Let me look.Prague" with nothing in between.
      const joined = /\p{Ll}{2}[.!?]$/u.test(tail) && /^\p{Lu}/u.test(text);
      if (started && (searched || joined)) text = `\n\n${text.trimStart()}`;
      searched = false;
      started = true;
      tail = (tail + text).slice(-3);
      yield text;
    }
  } catch (error) {
    if (!started) throw error;
    finish = 'error';
  }

  const rest = filter('', true);
  if (rest.trim()) {
    started = true;
    yield rest;
  }
  if (!started) throw new ChatError('upstream');
  if (finish !== 'stop') yield `\n\n${CUT_OFF}`;
  const sources = [...found.values()];
  const cited = sources.filter((source) => !source.uncited);
  for (const { title, url } of (cited.length ? cited : sources).slice(0, 3)) yield `\n\n${sourceMarker(title ?? '', url!)}`;
}
