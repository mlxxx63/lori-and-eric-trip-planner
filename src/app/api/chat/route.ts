import { createBudget } from '@/lib/chat/budget';
import { ChatError, ERROR_STATUS, REPLY_TIMEOUT_MS, apiKey } from '@/lib/chat/config';
import { clientIp, createLimiter, isSameOrigin, readRequest } from '@/lib/chat/limits';
import { readDollarsLeft, streamReply } from '@/lib/chat/openrouter';
import { buildMessages } from '@/lib/chat/prompt';

export const maxDuration = 60;

// no-transform, so nothing on the way holds the words back to compress them.
const headers = { 'cache-control': 'no-store, no-transform' };

const budget = createBudget(readDollarsLeft);
const secondsToWait = createLimiter();

const status = (ready: boolean, reason: 'not-configured' | 'budget-spent' | null = null) =>
  Response.json({ ready, reason }, { headers });

/** Lets the page say up front whether the chat can answer. */
export async function GET() {
  if (!apiKey()) return status(false, 'not-configured');
  try {
    return (await budget.left()) > 0 ? status(true) : status(false, 'budget-spent');
  } catch {
    return status(false);
  }
}

export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request.headers)) throw new ChatError('wrong-origin');
    if (!apiKey()) throw new ChatError('not-configured');
    const wait = secondsToWait(clientIp(request.headers));
    if (wait) throw new ChatError('slow-down', wait);
    const messages = buildMessages(await readRequest(request));

    const settle = await budget.reserve();
    const stop = new AbortController();
    const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(REPLY_TIMEOUT_MS)]);
    const reply = (async function* () {
      let cost: number | null = null;
      try {
        yield* streamReply(messages, signal, (usd) => (cost = usd));
      } finally {
        settle(cost);
      }
    })();

    // Wait for the first words before answering, because the status cannot change after that.
    const first = await reply.next();
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        if (!first.done) controller.enqueue(encoder.encode(first.value));
      },
      async pull(controller) {
        const { done, value } = await reply.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(value));
      },
      async cancel() {
        stop.abort();
        await reply.return();
      },
    });
    return new Response(body, { headers: { ...headers, 'content-type': 'text/plain; charset=utf-8' } });
  } catch (error) {
    const { code, retryAfter } = error instanceof ChatError ? error : unexpected(error);
    return Response.json(
      { error: code },
      { status: ERROR_STATUS[code], headers: retryAfter ? { ...headers, 'retry-after': String(retryAfter) } : headers },
    );
  }
}

/** Never logs the message: a failed request can quote the key in it. */
function unexpected(error: unknown) {
  const { name, cause } = error instanceof Error ? error : { name: 'unknown', cause: undefined };
  console.error('[chat] no reply:', name, (cause as { code?: string } | undefined)?.code ?? '');
  return new ChatError('upstream');
}
