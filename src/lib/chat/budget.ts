import { ChatError, REPLY_TIMEOUT_MS, RESERVE_USD } from './config';

const READING_MS = 15_000;
/** After a failed reading, how long until the next try. */
const RETRY_MS = 3_000;
/** OpenRouter adds a reply to the key's usage a little after it ends. */
const SETTLE_MS = 60_000;

interface Hold {
  usd: number;
  /** A reading taken after this includes the reply. */
  until: number;
}

/**
 * Stops the chat once the key has spent the budget. `readLeft` returns the US dollars left and
 * throws if it cannot tell, and then nobody gets a reply: better quiet than spending blind.
 *
 * A reading says nothing about replies still being written, so each one holds its worst case until
 * a later reading includes it. Server instances do not see each other's holds. A credit limit on
 * the key itself, set at OpenRouter, is the stop that covers all of them.
 */
export function createBudget(readLeft: () => Promise<number>, now = Date.now) {
  let reading: { freshUntil: number; left: Promise<number> } | undefined;
  let holds: Hold[] = [];

  /** Everyone who asks at the same time shares one reading. */
  function left(): Promise<number> {
    if (reading && now() < reading.freshUntil) return reading.left;
    const at = now();
    const mine = { freshUntil: at + READING_MS, left: readLeft() };
    reading = mine;
    void mine.left.then(
      () => (holds = holds.filter((hold) => hold.until > at)),
      () => (mine.freshUntil = now() + RETRY_MS),
    );
    return mine.left;
  }

  return {
    left,

    /** Call the result when the reply ends, with its cost in US dollars, or null if nobody told us. */
    async reserve(): Promise<(cost: number | null) => void> {
      const usd = await left();
      if (usd <= 0) throw new ChatError('budget-spent');
      // No await from here on, so two requests can never both take the last of the money.
      const held = holds.reduce((sum, hold) => sum + hold.usd, 0);
      if (held >= usd) throw new ChatError('slow-down', SETTLE_MS / 1000);
      const hold: Hold = { usd: RESERVE_USD, until: now() + REPLY_TIMEOUT_MS + SETTLE_MS };
      holds.push(hold);
      return (cost) => {
        hold.usd = cost ?? hold.usd;
        hold.until = now() + SETTLE_MS;
      };
    },
  };
}
