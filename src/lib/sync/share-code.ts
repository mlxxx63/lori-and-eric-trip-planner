/** 32 symbols without the look-alikes i, l, o and u, so a code can be read out loud or typed by hand. */
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';

/** 256 is a multiple of 32, so the remainder favours no symbol. */
const random = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte % 32]).join('');

/** 26 symbols of 5 random bits each: 130 bits, far beyond guessing. */
export const newTripId = () => random(26);

/** 35 bits. It only has to differ from the others in the same trip, and shorter ones make a shorter link. */
export const newItemId = () => random(7);

/** Only a complete code passes, so a link that lost its end is caught instead of opening an empty trip. */
export function isTripId(s: unknown): s is string {
  return typeof s === 'string' && /^[0-9a-hjkmnp-tv-z]{26}$/.test(s);
}
