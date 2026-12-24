import { describe, expect, it } from 'vitest';
import { estimate, FLIGHT, stayDates } from './budget';
import { formatTime } from './dates';
import { borderStop, closestTo, itineraries } from './flights';
import { toCalendar } from './ics';
import { SAVED_RATES } from './money';
import { checklistFor, practical } from './practical';
import { trainBetween } from './travel';
import type { PlanItem, Trip } from './types';

const item = (more: Partial<PlanItem>): PlanItem => ({ id: 'a', date: '2027-03-12', slot: 'evening', title: 'Dinner', time: null, note: '', refId: null, costCad: 90, url: null, order: 1, updatedAt: 1, deleted: false, ...more });
const trip = (...items: PlanItem[]): Trip => ({
  v: 1,
  id: 'x'.repeat(26),
  route: { start: '2027-03-09', legs: [{ city: 'budapest', nights: 5 }, { city: 'vienna', nights: 4 }, { city: 'prague', nights: 4 }], updatedAt: 1 },
  items: Object.fromEntries(items.map((i) => [i.id, i])),
  stays: {},
  checks: {},
});

describe('the calendar file', () => {
  const lines = (t: Trip) => toCalendar(t, new Date('2026-12-24T12:00:00Z')).replaceAll('\r\n ', '').split('\r\n');

  it('has the travel days even before anything is planned', () => {
    const said = lines(trip()).filter((l) => l.startsWith('SUMMARY'));
    expect(said).toEqual(['SUMMARY:Fly to Budapest', 'SUMMARY:Arrive in Budapest', 'SUMMARY:Train to Vienna', 'SUMMARY:Train to Prague', 'SUMMARY:Fly home to Halifax']);
  });
  it('keeps a time as local time, and says which part of the day when there is none', () => {
    const file = lines(trip(item({ id: 'a', time: '19:30' }), item({ id: 'b', title: 'Walk, then cake' }), item({ id: 'c', date: '' }), item({ id: 'd', deleted: true })));
    expect(file).toContain('DTSTART:20270312T193000');
    expect(file).toContain('SUMMARY:Evening: Walk\\, then cake');
    expect(file.filter((l) => l.startsWith('UID')).filter((l) => /UID:[a-d]@/.test(l))).toHaveLength(2);
  });
  it('never writes a line longer than calendars accept', () => {
    const file = toCalendar(trip(item({ note: 'Žluťoučký kůň úpěl ďábelské ódy 🍰 '.repeat(20) })));
    for (const line of file.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe('getting around', () => {
  it('turns the stations around for the other direction', () => {
    const there = trainBetween('budapest', 'vienna')!;
    const back = trainBetween('vienna', 'budapest')!;
    expect([back.fromStation, back.toStation]).toEqual([there.toStation, there.fromStation]);
    expect(back.time).toBe(there.time);
    expect(trainBetween('prague', 'budapest')).not.toBeNull();
  });
  it('finds where the passport line comes between two flights', () => {
    const by = (id: string) => itineraries.find((i) => i.id === id)!;
    expect(borderStop(by('mar9-bud-prg').out)).toBe('Munich');
    expect(borderStop(by('mar9-vie').out)).toBeNull();
  });
  it('compares only with a ticket for nearly the same trip', () => {
    expect(closestTo('2027-03-10', 'budapest', 'prague')?.id).toBe('mar9-bud-prg');
    expect(closestTo('2027-05-10', 'budapest', 'prague')).toBeNull();
  });
});

describe('what it adds up to', () => {
  it('counts nights from the landing day', () => {
    expect(stayDates(trip())).toMatchObject({ budapest: { from: '2027-03-10', to: '2027-03-15' }, vienna: { from: '2027-03-15', to: '2027-03-19' }, prague: { from: '2027-03-19', to: '2027-03-23' } });
  });
  it('is a sensible number, and grows with the plan', () => {
    const total = (t: Trip) => Object.values(estimate(t, SAVED_RATES)).filter((n) => typeof n === 'number').reduce((a, b) => a + b, 0);
    expect(total(trip(item({ costCad: 500 })))).toBeGreaterThan(total(trip()));
  });
  it('counts booked flights once, at the price they paid', () => {
    const guess = estimate(trip(), SAVED_RATES);
    const booked = estimate(trip(item({ refId: FLIGHT, costCad: 2600 })), SAVED_RATES);
    expect([guess.paid, booked.paid, booked.flights, booked.plans]).toEqual([false, true, 2600, 0]);
    expect(booked.stays).toBe(guess.stays);
  });
});

describe('good to know', () => {
  it('has phrases for every language they need, and a checklist without repeats', () => {
    expect(practical.phrases.map((p) => p.city).sort()).toEqual(['budapest', 'prague', 'vienna']);
    for (const season of ['march', 'july'] as const) {
      const ids = checklistFor(season).map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toContain('book-flights');
    }
  });
  it('writes times the way they would say them', () => {
    expect(['00:05', '09:30', '12:00', '19:00'].map(formatTime)).toEqual(['12:05 am', '9:30 am', '12 pm', '7 pm']);
  });
});
