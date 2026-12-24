import { expect, it } from 'vitest';
import { isTripId, newTripId } from './share-code';

it('makes codes that work in a link as they are and never repeat', () => {
  const codes = Array.from({ length: 5000 }, newTripId);
  expect(new Set(codes).size).toBe(codes.length);
  expect(codes.filter((code) => !isTripId(code) || encodeURIComponent(code) !== code)).toEqual([]);
});

it('carries at least 128 random bits', () => {
  const codes = Array.from({ length: 5000 }, newTripId);
  const bits = Array.from({ length: codes[0].length }, (_, place) => Math.log2(new Set(codes.map((c) => c[place])).size));
  expect(bits.reduce((a, b) => a + b)).toBeGreaterThanOrEqual(128);
});

it('turns away anything that is not a complete code', () => {
  const code = newTripId();
  const wrong = [null, undefined, 42, {}, '', code.slice(1), code.slice(0, -1), `${code}0`, `${code}\n`, ` ${code.slice(1)}`, 'A'.repeat(26), 'l'.repeat(26), `../${'0'.repeat(23)}`];
  for (const s of wrong) expect(isTripId(s), JSON.stringify(s)).toBe(false);
});
