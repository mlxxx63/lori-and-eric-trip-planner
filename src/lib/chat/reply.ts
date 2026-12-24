import { SLOTS, type Slot } from '../types';

/** The longest question the server takes, for the text box. */
export const MAX_QUESTION = 2_000;

/** A reply cut into what the page draws: words, and markers that become buttons. */
export type Segment =
  | { type: 'text'; text: string }
  | { type: 'add'; refId: string }
  | { type: 'idea'; title: string; slot: Slot; costCad: number | null; date?: string }
  | { type: 'source'; title: string; url: string };

// From [[ to ]], or to the end of the line if it never closes. One that never closes is
// still arriving or broken, and stays hidden either way.
const MARKER = /\[{2,}(.*?)(\]{2,}|$)/gm;

/** Web links only, so a marker can never put javascript: behind a button. */
function isWebUrl(url: string) {
  try {
    return /^https?:$/.test(new URL(url).protocol);
  } catch {
    return false;
  }
}

function readMarker(inner: string, isKnownId: (id: string) => boolean): Segment | null {
  const [kind, ...rest] = inner.split(':');
  const parts = rest.join(':').split('|').map((part) => part.trim());
  switch (kind.trim().toLowerCase()) {
    case 'add':
      return parts.length === 1 && isKnownId(parts[0]) ? { type: 'add', refId: parts[0] } : null;
    case 'idea': {
      const [title, when, price, day] = parts;
      const slot = SLOTS.find((s) => s === when?.toLowerCase());
      const cost = /^(?:\$?(\d{1,6})|\?)$/.exec(price ?? '');
      if (parts.length < 3 || parts.length > 4 || !title || !slot || !cost) return null;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? day : undefined;
      return { type: 'idea', title, slot, costCad: cost[1] ? Number(cost[1]) : null, date };
    }
    case 'source': {
      const [title, url] = parts;
      return parts.length === 2 && title && isWebUrl(url) ? { type: 'source', title, url } : null;
    }
    default:
      return null;
  }
}

/** Safe to call on every chunk with the reply so far: a marker appears once it is complete. */
export function parseReply(text: string, isKnownId: (id: string) => boolean): Segment[] {
  const segments: Segment[] = [];
  let words = '';
  let at = 0;
  const endWords = () => {
    // Replies are plain text, but models like to add bold marks anyway.
    const text = words.replace(/\*{2,}/g, '');
    if (text.trim()) segments.push({ type: 'text', text });
    words = '';
  };
  for (const match of text.matchAll(MARKER)) {
    words += text.slice(at, match.index);
    at = match.index + match[0].length;
    const marker = match[2] ? readMarker(match[1], isKnownId) : null;
    if (marker) {
      endWords();
      segments.push(marker);
    }
  }
  // A "[" or "*" at the very end may be the first half of a marker or a bold mark.
  words += text.slice(at).replace(/(?:\[|\*+)$/, '');
  endWords();
  return segments;
}

/** The only marker the server writes. A bracket or bar from a page title would break it. */
export function sourceMarker(title: string, url: string) {
  const label = title.replace(/[[\]|\s]+/g, ' ').trim().slice(0, 80) || new URL(url).hostname;
  return `[[source:${label}|${url.replace(/[[\]|]/g, encodeURIComponent)}]]`;
}
