import { describe, expect, it, vi } from 'vitest';
import { createBudget } from './budget';
import { ChatError, RESERVE_USD } from './config';

const SECOND = 1000;

function setup(left: number | (() => Promise<number>)) {
  let time = 1_000_000;
  const read = vi.fn(typeof left === 'number' ? async () => left : left);
  const budget = createBudget(read, () => time);
  return { budget, read, wait: (ms: number) => (time += ms) };
}
const outcome = (p: Promise<unknown>) => p.then(() => 'reply', (e: unknown) => (e instanceof ChatError ? e.code : 'unreadable'));

describe('the budget', () => {
  it.each([
    [10, 'reply'],
    [0.001, 'reply'],
    [0, 'budget-spent'],
    [-0.02, 'budget-spent'],
  ])('with $%s left the answer is %s', async (left, expected) => {
    expect(await outcome(setup(left).budget.reserve())).toBe(expected);
  });

  it('refuses when it cannot tell what is left, and tries again a moment later', async () => {
    const { budget, read, wait } = setup(vi.fn(async () => 10).mockRejectedValueOnce(new Error('offline')));
    expect(await outcome(budget.reserve())).toBe('unreadable');
    expect(await outcome(budget.reserve())).toBe('unreadable');
    expect(read).toHaveBeenCalledTimes(1);
    wait(4 * SECOND);
    expect(await outcome(budget.reserve())).toBe('reply');
  });

  it('never lets an old reading stand in for one that failed', async () => {
    const { budget, wait } = setup(vi.fn().mockResolvedValueOnce(10).mockRejectedValue(new Error('offline')));
    expect(await outcome(budget.reserve())).toBe('reply');
    wait(20 * SECOND);
    expect(await outcome(budget.reserve())).toBe('unreadable');
  });

  it('lets a burst overshoot by less than one reply, on a single reading', async () => {
    const left = 2.5 * RESERVE_USD;
    const { budget, read } = setup(left);
    const outcomes = await Promise.all(Array.from({ length: 200 }, () => outcome(budget.reserve())));
    const replies = outcomes.filter((o) => o === 'reply').length;
    expect(replies * RESERVE_USD - left).toBeLessThan(RESERVE_USD);
    expect(replies).toBe(3);
    // The money is not gone yet, so the others are only asked to wait.
    expect(outcomes.filter((o) => o === 'slow-down')).toHaveLength(197);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('frees what a reply did not use once its real cost is known', async () => {
    const { budget } = setup(0.01);
    const settle = await budget.reserve();
    expect(await outcome(budget.reserve())).toBe('slow-down');
    settle(0.0004);
    expect(await outcome(budget.reserve())).toBe('reply');
  });

  it('counts the worst case when the cost is unknown, until a later reading must include it', async () => {
    const { budget, wait } = setup(0.01);
    (await budget.reserve())(null);
    wait(30 * SECOND);
    expect(await outcome(budget.reserve())).toBe('slow-down');
    wait(31 * SECOND);
    expect(await outcome(budget.reserve())).toBe('reply');
  });

  it('forgets a reply that never reported back', async () => {
    const { budget, wait } = setup(0.01);
    await budget.reserve();
    wait(90 * SECOND);
    expect(await outcome(budget.reserve())).toBe('slow-down');
    wait(30 * SECOND);
    expect(await outcome(budget.reserve())).toBe('reply');
  });

  it('reads again after a while and stops once the money is gone', async () => {
    const { budget, read, wait } = setup(vi.fn().mockResolvedValueOnce(1).mockResolvedValue(-0.01));
    expect(await budget.left()).toBe(1);
    wait(10 * SECOND);
    expect(await budget.left()).toBe(1);
    wait(6 * SECOND);
    expect(await outcome(budget.reserve())).toBe('budget-spent');
    expect(read).toHaveBeenCalledTimes(2);
  });
});
