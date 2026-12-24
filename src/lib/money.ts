import { isEvent } from './data';
import type { LocalCurrency, Place, TripEvent } from './types';

export interface Rates {
  date: string;
  /** How much of each currency one Canadian dollar buys. */
  perCad: Record<LocalCurrency, number>;
}

/** European Central Bank rates via frankfurter.dev, used until (or unless) today's load. */
export const SAVED_RATES: Rates = { date: '2026-12-23', perCad: { EUR: 0.65121, HUF: 238.88, CZK: 15.9351 } };

export async function fetchRates(signal?: AbortSignal): Promise<Rates | null> {
  try {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=CAD&symbols=EUR,HUF,CZK', { signal });
    const { date, rates } = await res.json();
    const ok = (['EUR', 'HUF', 'CZK'] as const).every((c) => typeof rates?.[c] === 'number' && rates[c] > 0);
    return ok && typeof date === 'string' ? { date, perCad: rates } : null;
  } catch {
    return null;
  }
}

export const toCad = (amount: number, currency: LocalCurrency, rates: Rates) => amount / rates.perCad[currency];

/** Rounded the way people talk about prices: $7, $45, $310. */
export function roundCad(n: number) {
  const step = n < 20 ? 1 : n < 200 ? 5 : 10;
  return Math.round(n / step) * step;
}

export const formatCad = (n: number) => `$${Math.round(n).toLocaleString('en-CA')}`;

export function formatLocal(amount: number, currency: LocalCurrency) {
  if (currency === 'EUR') return `€${amount % 1 ? amount.toFixed(2) : amount.toLocaleString('en-CA')}`;
  return `${Math.round(amount).toLocaleString('en-CA')} ${currency === 'HUF' ? 'Ft' : 'Kč'}`;
}

/** Estimated Canadian dollars for the two of them, or null when we have no price. */
export function costForTwo(ref: Place | TripEvent, rates: Rates): number | null {
  if (ref.priceAmount == null || (!isEvent(ref) && ref.kind === 'hotel')) return null;
  if (ref.priceAmount === 0) return 0;
  return ref.priceCurrency ? roundCad(toCad(ref.priceAmount * 2, ref.priceCurrency, rates)) : null;
}

export const nightlyCad = (p: Place, july: boolean, rates: Rates) => {
  const amount = july ? (p.priceAmountJuly ?? p.priceAmount) : p.priceAmount;
  return amount != null && p.priceCurrency ? roundCad(toCad(amount, p.priceCurrency, rates)) : null;
};
