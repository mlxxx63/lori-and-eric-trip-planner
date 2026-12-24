/** Read when needed, not when the module loads, so a site built before the key was added still finds it. */
const setting = (name: string) => process.env[name]?.trim() || undefined;

export const apiKey = () => setting('OPENROUTER_API_KEY');
export const baseUrl = () => (setting('OPENROUTER_BASE_URL') ?? 'https://openrouter.ai/api/v1').replace(/\/+$/, '');

/** The cheapest DeepSeek in December 2026, then whatever their small model is by the time they travel. */
export const models = () => [
  ...new Set([setting('CHAT_MODEL') ?? 'deepseek/deepseek-v4.1-flash-1214', '~deepseek/deepseek-flash-latest']),
];

export function budgetUsd() {
  const usd = Number(setting('CHAT_BUDGET_USD') ?? 10);
  return Number.isFinite(usd) && usd >= 0 ? usd : 10;
}

/**
 * US dollars per million tokens. OpenRouter picks between dozens of providers of the same model,
 * and the dearest asks 45 times the listed price. A CHAT_MODEL above this is skipped: the fallback answers.
 */
export const MAX_PRICE = { prompt: 0.3, completion: 1.2 };
export const MAX_REPLY_TOKENS = 700;
/** Every search also sends the whole conversation to the model again. */
export const MAX_SEARCHES = 2;

/**
 * Set aside for a reply until its real cost is known, usually far under a cent. It covers the dearest
 * one the limits here allow: the longest prompt in three model turns at MAX_PRICE, and two searches.
 */
export const RESERVE_USD = 0.05;

export const REPLY_TIMEOUT_MS = 45_000;

export const ERROR_STATUS = {
  'bad-request': 400,
  'budget-spent': 402,
  'wrong-origin': 403,
  'slow-down': 429,
  upstream: 502,
  'not-configured': 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

/** Carries only what the visitor may see. */
export class ChatError extends Error {
  constructor(
    readonly code: ErrorCode,
    /** Seconds */
    readonly retryAfter?: number,
  ) {
    super(code);
  }
}
