import { describe, expect, it } from 'vitest';
import { SEASONS } from '@/components/home/season';
import { addDays, daysBetween, formatDate, formatRange, weekday } from './dates';
import { events, findRef, places } from './data';
import { airbnb, googleFlights, mapsRoute } from './links';
import { closedReason, draftDay, eventsOn, holidayOn, placesFor, runsOn, slotFor, startOn } from './suggest';
import { buildDays, changeRoute, homeDate, itemsOn, moveTo, splitNights } from './trip';
import type { PlanItem, Trip, TripEvent } from './types';

const route = { start: '2027-03-09', legs: [{ city: 'budapest', nights: 5 }, { city: 'vienna', nights: 4 }, { city: 'prague', nights: 4 }] } as Trip['route'];
const item = (id: string, date: string, refId: string | null = null): PlanItem => ({ id, date, slot: 'morning', title: id, time: null, note: '', refId, costCad: null, url: null, order: 0, updatedAt: 1, deleted: false });
const trip = (...items: PlanItem[]): Trip => ({ v: 1, id: 'x'.repeat(24), route: { ...route, updatedAt: 1 }, items: Object.fromEntries(items.map((i) => [i.id, i])), stays: {}, checks: {} });

describe('dates', () => {
  it('is not moved by the clock changes in Canada or Europe', () => {
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15');
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(daysBetween('2027-03-09', '2027-04-02')).toBe(24);
  });
  it('knows the weekdays the trip hangs on', () => {
    expect(weekday('2027-03-07')).toBe(0);
    expect(formatDate('2027-07-01', 'long')).toBe('Thursday 1 July');
    expect(formatRange('2027-06-28', '2027-07-05')).toBe('28 June to 5 July');
    expect(formatRange('2027-03-09', '2027-03-23')).toBe('9 to 23 March');
  });
});

describe('building the timeline', () => {
  const days = buildDays(route);
  it('starts with the overnight flight and ends flying home', () => {
    expect(days).toHaveLength(15);
    expect(days[0]).toMatchObject({ number: 1, date: '2027-03-09', kind: 'fly-out' });
    expect(days[1]).toMatchObject({ date: '2027-03-10', kind: 'arrive', city: 'budapest' });
    expect(days[14]).toMatchObject({ number: 15, date: '2027-03-23', kind: 'fly-home', city: 'prague' });
    expect(homeDate(route)).toBe('2027-03-23');
  });
  it('marks the train days', () => {
    expect(days.filter((d) => d.kind === 'move').map((d) => [d.date, d.from, d.city])).toEqual([
      ['2027-03-15', 'budapest', 'vienna'],
      ['2027-03-19', 'vienna', 'prague'],
    ]);
  });
  it('shares nights out without losing any', () => {
    for (let n = 3; n <= 30; n++) expect(splitNights(['budapest', 'vienna', 'prague'], n).reduce((s, l) => s + l.nights, 0)).toBe(n);
    expect(splitNights(['budapest', 'vienna', 'prague'], 13).map((l) => l.nights)).toEqual([5, 4, 4]);
  });
});

describe('changing dates', () => {
  it('keeps ordinary plans on the same day of the same city', () => {
    const { trip: next, parked } = changeRoute(trip(item('walk', '2027-03-16')), { ...route, start: '2027-07-01' }, 9);
    expect(next.items.walk.date).toBe('2027-07-08');
    expect(parked).toEqual([]);
  });
  it('follows a city when the order changes', () => {
    const legs = [...route.legs].reverse();
    const { trip: next } = changeRoute(trip(item('walk', '2027-03-20')), { ...route, legs }, 9);
    expect(next.items.walk.date).toBe('2027-03-11');
  });
  it('leaves a concert on its own date, and parks it when that no longer works', () => {
    const night = 'budapest-arcadi-volodos-recital';
    const later = { ...route, legs: [{ city: 'budapest' as const, nights: 9 }, { city: 'vienna' as const, nights: 2 }, { city: 'prague' as const, nights: 2 }] };
    const start = { ...trip(item('piano', '2027-03-17', night)), route: { ...later, updatedAt: 1 } };
    expect(changeRoute(start, { ...later, start: '2027-03-10' }, 9).trip.items.piano.date).toBe('2027-03-17');
    const summer = changeRoute(start, { ...later, start: '2027-07-01' }, 9);
    expect(summer.trip.items.piano.date).toBe('');
    expect(summer.parked.map((p) => p.id)).toEqual(['piano']);
  });
  it('parks plans for days that no longer exist rather than dropping them', () => {
    const legs = [{ city: 'budapest' as const, nights: 2 }, { city: 'vienna' as const, nights: 4 }, { city: 'prague' as const, nights: 4 }];
    const { trip: next } = changeRoute(trip(item('late', '2027-03-14')), { ...route, legs }, 9);
    expect(itemsOn(next, '').map((i) => i.id)).toEqual(['late']);
  });
});

describe('suggestions', () => {
  it('only offers events that run that day', () => {
    const market = events.find((e) => e.id === 'prague-lesser-town-market')!;
    expect(runsOn(market, '2027-03-09')).toBe(true); // Tuesday
    expect(runsOn(market, '2027-03-10')).toBe(false);
    for (const e of eventsOn('vienna', '2027-03-26')) expect(runsOn(e, '2027-03-26')).toBe(true);
    expect(holidayOn('budapest', '2027-03-15')?.title).toMatch(/National Day/);
  });
  it('says when somewhere is closed and puts it last', () => {
    for (const { place, closed } of placesFor('vienna', '2027-03-15', 'see')) expect(!!closed).toBe(closedReason(place, '2027-03-15') !== null);
    const flags = placesFor('budapest', '2027-03-15', 'see').map((x) => !!x.closed);
    expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
  });
  it('fills every day of both trips with open, unrepeated places in the right city', () => {
    for (const start of ['2027-03-09', '2027-07-01']) {
      const used = new Set<string>();
      for (const day of buildDays({ ...route, start })) {
        const drafts = draftDay(day, used);
        if (day.kind === 'stay') expect(drafts.length).toBeGreaterThanOrEqual(4);
        for (const { ref } of drafts) {
          expect(used.has(ref.id)).toBe(false);
          expect(ref.city).toBe(day.city);
          if (!('startDate' in ref)) expect(closedReason(ref, day.date)).toBeNull();
          used.add(ref.id);
        }
      }
    }
  });
});

describe('data', () => {
  it('is complete enough to show', () => {
    expect(new Set([...events, ...places].map((x) => x.id)).size).toBe(events.length + places.length);
    for (const x of [...events, ...places]) {
      expect(x.blurb.length, x.id).toBeGreaterThan(20);
      expect(Math.abs(x.lat - 49), x.id).toBeLessThan(2.5);
      expect(x.sourceUrl, x.id).toMatch(/^https?:\/\//);
    }
    for (const e of events) expect(e.endDate >= e.startDate, e.id).toBe(true);
  });
});

describe('links', () => {
  it('builds the exact Google Flights search that was checked by hand', () => {
    const url = googleFlights({ start: '2027-03-09', home: '2027-03-23', into: 'budapest', homeFrom: 'prague' });
    expect(url).toContain('tfs=GhoSCjIwMjctMDMtMDlqBRIDWUhacgUSA0JVRBoaEgoyMDI3LTAzLTIzagUSA1BSR3IFEgNZSFpCAgEBSAGYAQM&');
    expect(googleFlights({ start: '2027-07-01', home: '2027-07-15', into: 'vienna', homeFrom: 'vienna' })).toContain('tfs=GhoSCjIwMjctMDctMDFqBRIDWUhacgUSA1ZJRRoaEgoyMDI3LTA3LTE1agUSA1ZJRXIFEgNZSFpCAgEBSAGYAQE&');
  });
  it('escapes places and needs two stops for a route', () => {
    expect(airbnb('District V, Budapest', '2027-03-10', '2027-03-15')).toBe('https://www.airbnb.ca/s/District%20V%2C%20Budapest/homes?checkin=2027-03-10&checkout=2027-03-15&adults=2');
    expect(mapsRoute([{ lat: 1, lng: 2 }])).toBeNull();
  });
});

describe('days a market or show is not on', () => {
  const market = events.find((e) => e.notOn)!;
  it('hides a market on the days it is shut', () => {
    expect(runsOn(market, '2027-03-15')).toBe(false);
    expect(runsOn(market, '2027-03-16')).toBe(true);
  });
  it('never drafts a show that only plays some nights', () => {
    const some = events.filter((e) => e.someNights);
    expect(some.length).toBeGreaterThan(0);
    for (const legs of [['budapest', 'vienna', 'prague'], ['prague', 'vienna', 'budapest']] as const) {
      const days = buildDays({ start: '2027-07-05', legs: legs.map((city) => ({ city, nights: 5 })) });
      for (const d of days) for (const { ref } of draftDay(d, new Set())) expect(some).not.toContain(ref);
    }
  });
});

describe('when things start', () => {
  const opera = findRef('budapest-opera-hunyadi-laszlo') as TripEvent;
  const seat = (over: Partial<PlanItem> = {}): PlanItem => ({ ...item('opera', '2027-03-12', opera.id), slot: 'evening', time: '18:00', ...over });

  it('knows the time of each night, and nothing on nights it does not play', () => {
    expect(['2027-03-12', '2027-03-13', '2027-03-19', '2027-03-21'].map((d) => startOn(opera, d))).toEqual(['18:00', null, null, '11:00']);
  });
  it('puts it in the part of the day it starts in, whatever they were filling in', () => {
    expect(slotFor(opera, '2027-03-12', 'morning')).toBe('evening');
    expect(slotFor(opera, '2027-03-21', 'evening')).toBe('morning');
    expect(slotFor(places[0], '2027-03-12', 'evening')).toBe('evening');
  });
  it('takes the start of the new day when it moves, and forgets it when there is none', () => {
    expect(moveTo(seat(), '2027-03-21')).toEqual({ date: '2027-03-21', slot: 'morning', time: '11:00' });
    expect(moveTo(seat(), '')).toEqual({ date: '', slot: 'evening', time: null });
    expect(moveTo(seat({ date: '', time: null }), '2027-03-14')).toEqual({ date: '2027-03-14', slot: 'evening', time: '18:00' });
  });
  it('never touches a time they typed themselves', () => {
    expect(moveTo(seat({ time: '17:15' }), '2027-03-21')).toEqual({ date: '2027-03-21', slot: 'evening', time: '17:15' });
    expect(moveTo({ ...item('lunch', '2027-03-12'), time: '12:30' }, '2027-03-13').time).toBe('12:30');
  });
  it('lists timed things by the clock and leaves the rest where they put them', () => {
    const at = (id: string, order: number, time: string | null) => ({ ...item(id, '2027-03-12'), order, time });
    const day = trip(at('opera', 1, '18:00'), at('stroll', 2, null), at('drinks', 3, '17:00'));
    expect(itemsOn(day, '2027-03-12').map((i) => i.id)).toEqual(['drinks', 'stroll', 'opera']);
  });
  it('puts supper after an early opera and before a late one', () => {
    const evening = (date: string) => draftDay(buildDays(route).find((d) => d.date === date)!, new Set()).filter((d) => d.slot === 'evening').map(({ ref }) => ('kind' in ref ? ref.kind : startOn(ref, date)));
    expect(evening('2027-03-12')).toEqual(['18:00', 'restaurant']);
    for (const e of events) for (const d of buildDays(route)) if (d.kind === 'stay' && d.city === e.city && (startOn(e, d.date) ?? '') >= '19:00') expect(evening(d.date)[0], d.date).toBe('restaurant');
  });
  it('is written as a time, on days it is really on, and never for a guessed date', () => {
    for (const e of events.filter((x) => x.starts)) {
      expect(e.dateStatus, e.id).toBe('confirmed');
      for (const [date, time] of typeof e.starts === 'string' ? [[e.startDate, e.starts]] : Object.entries(e.starts!)) {
        expect(time, e.id).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
        if (typeof e.starts !== 'string') expect(runsOn(e, date), `${e.id} ${date}`).toBe(true);
      }
    }
  });
});

describe('the guide', () => {
  it('only promotes things they would be there for on the suggested dates', () => {
    for (const { start, highlights } of Object.values(SEASONS)) {
      const days = buildDays({ ...route, start }).filter((d) => d.kind !== 'fly-out' && d.kind !== 'fly-home');
      for (const id of highlights) {
        const event = findRef(id) as TripEvent;
        expect(days.some((d) => d.city === event.city && runsOn(event, d.date)), id).toBe(true);
        expect(event.photo, id).toBeTruthy();
      }
    }
  });
  it('writes times the way they read them at home', () => {
    for (const x of [...events, ...places]) {
      const text = 'kind' in x ? [x.tip, x.hoursNote, x.seasonNote, x.priceNote, x.blurb] : [x.timeNote, x.dateNote, x.priceNote, x.blurb];
      for (const t of text) expect(t ?? '', x.id).not.toMatch(/\d:\d\d(?! ?[ap]m)/);
    }
  });
  it('writes every web address the way a saved plan does, so nothing looks changed', () => {
    for (const x of [...events, ...places]) for (const url of [x.officialUrl, x.sourceUrl]) if (url) expect(new URL(url).href).toBe(url);
  });
});
