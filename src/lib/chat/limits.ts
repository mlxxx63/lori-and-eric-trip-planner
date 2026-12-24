import { z } from 'zod';
import { CITY_IDS } from '../types';
import { ChatError } from './config';
import { MAX_QUESTION } from './reply';

/**
 * Keeps other websites from running their chat on this key through their visitors' browsers.
 * Pages cannot fake these headers. Scripts can, which is what the limiter and the budget are for.
 */
export function isSameOrigin(headers: Headers) {
  if (headers.get('sec-fetch-site') === 'same-origin') return true;
  // Older Safari does not send that one.
  const host = (headers.get('x-forwarded-host') ?? headers.get('host') ?? '').split(',')[0].trim();
  const origin = headers.get('origin') ?? '';
  return host !== '' && URL.canParse(origin) && new URL(origin).host === host;
}

export const clientIp = (headers: Headers) =>
  headers.get('x-forwarded-for')?.split(',')[0].trim() || headers.get('x-real-ip') || 'unknown';

/** Roomy enough for a whole family on one home connection. */
const WINDOWS = [
  { ms: 60_000, max: 15 },
  { ms: 3_600_000, max: 120 },
];
const MAX_VISITORS = 2_000;

/**
 * Counts requests per visitor in this server's memory. Serverless hosting runs several instances
 * that do not share it and forget it when they stop, so this only slows abuse down.
 * The budget is the real backstop.
 */
export function createLimiter(now = Date.now) {
  const visits = new Map<string, number[]>();

  /** Seconds to wait, or 0 when the request may go ahead. */
  return (ip: string): number => {
    const t = now();
    const recent = (visits.get(ip) ?? []).filter((at) => t - at < WINDOWS[1].ms);
    const wait = Math.max(
      ...WINDOWS.map(({ ms, max }) => {
        const inWindow = recent.filter((at) => t - at < ms);
        return inWindow.length < max ? 0 : inWindow[inWindow.length - max] + ms - t;
      }),
    );
    if (wait === 0) recent.push(t);
    // Put back last, so the first in the map is whoever has been quiet the longest.
    visits.delete(ip);
    visits.set(ip, recent);
    if (visits.size > MAX_VISITORS) visits.delete(visits.keys().next().value!);
    return Math.ceil(wait / 1000);
  };
}

/** As much as a whole saved trip may weigh. */
const MAX_BODY = 256 * 1024;

/** 20xx only, because the day after 9999-12-31 no longer looks like YYYY-MM-DD. */
const day = z.iso.date().startsWith('20');

const body = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).min(1).max(200),
  context: z.object({
    date: day.nullable(),
    route: z
      .object({
        start: day,
        legs: z.array(z.object({ city: z.enum(CITY_IDS), nights: z.int().min(1).max(60) })).min(1).max(6),
      })
      .nullable(),
    items: z.array(z.object({ date: day.or(z.literal('')), slot: z.string(), title: z.string() })).max(1_000),
  }),
});

export type ChatRequest = z.infer<typeof body>;

async function readText(request: Request) {
  if (!request.body) return '';
  let text = '';
  for await (const part of request.body.pipeThrough(new TextDecoderStream())) {
    text += part;
    if (text.length > MAX_BODY) throw new ChatError('bad-request');
  }
  return text;
}

/** Long history and plans are fine, the prompt trims them. Only the new question has a length limit. */
export async function readRequest(request: Request): Promise<ChatRequest> {
  let json: unknown;
  try {
    json = JSON.parse(await readText(request));
  } catch {
    throw new ChatError('bad-request');
  }
  const parsed = body.safeParse(json);
  if (!parsed.success) throw new ChatError('bad-request');
  const last = parsed.data.messages[parsed.data.messages.length - 1];
  if (last.role !== 'user' || !last.content.trim() || last.content.length > MAX_QUESTION) throw new ChatError('bad-request');
  return parsed.data;
}
