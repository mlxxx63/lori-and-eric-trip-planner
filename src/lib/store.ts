'use client';

import { useSyncExternalStore } from 'react';
import { findRef, isEvent, refTitle } from './data';
import { SAVED_RATES, costForTwo, fetchRates, type Rates } from './money';
import { createSync, type SyncStatus } from './sync/engine';
import { mergeTrips, stampAfter } from './sync/merge';
import { createRemote } from './sync/remote';
import { parseTrip } from './sync/schema';
import { startOn } from './suggest';
import { newItemId, newTripId } from './sync/share-code';
import { changeRoute } from './trip';
import type { CityId, PlanItem, Place, Route, Slot, StayChoice, Trip, TripEvent } from './types';

const KEY = 'trip';

export interface Notice {
  id: number;
  text: string;
  undo?: () => void;
}

interface State {
  /** False until this device's saved trip has been read. */
  ready: boolean;
  trip: Trip | null;
  rates: Rates;
  sync: SyncStatus;
  notice: Notice | null;
  /** The day open on the plan page, so the helper knows which one they mean. */
  viewing: string | null;
}

const initial: State = { ready: false, trip: null, rates: SAVED_RATES, sync: 'device-only', notice: null, viewing: null };
let state = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Pick one field at a time, so a component only redraws when that field changes. */
export function useStore<K extends keyof State>(key: K): State[K] {
  return useSyncExternalStore(subscribe, () => state[key], () => initial[key]);
}

function readSaved(): Trip | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseTrip(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function put(trip: Trip | null) {
  set({ trip });
  try {
    if (trip) localStorage.setItem(KEY, JSON.stringify(trip));
    else localStorage.removeItem(KEY);
    document.documentElement.toggleAttribute('data-has-trip', !!trip);
  } catch {
    notify('This browser is not letting us save. Your changes will be lost when you close the page.');
  }
}

const sync = createSync({
  remote: createRemote(),
  read: () => state.trip,
  write: put,
  onStatus: (status) => set({ sync: status }),
});

let booted = false;
/** Called once in the browser, when the page first loads. */
export function boot() {
  if (booted) return;
  booted = true;
  set({ ready: true, trip: readSaved() });
  sync.start();
  // The same trip open in two tabs
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) set({ trip: readSaved() });
  });
  void fetchRates(AbortSignal.timeout(6000)).then((rates) => rates && set({ rates }));
}

let noticeId = 0;
export function notify(text: string, undo?: () => void) {
  set({ notice: { id: ++noticeId, text, undo } });
}
export const dismiss = () => set({ notice: null });
export const lookAt = (viewing: string | null) => set({ viewing });

/** Puts back only what one change touched, leaving anything newer alone. */
function undoOf(before: Trip, after: Trip): () => void {
  return () => {
    const now = state.trip;
    if (!now) return;
    const t = stampAfter(now);
    const items = { ...now.items };
    for (const id of Object.keys(after.items)) {
      if (after.items[id] === before.items[id]) continue;
      items[id] = before.items[id] ? { ...before.items[id], updatedAt: t } : { ...items[id], deleted: true, updatedAt: t };
    }
    const stays = { ...now.stays };
    for (const city of Object.keys(after.stays) as CityId[]) {
      if (after.stays[city] === before.stays[city]) continue;
      stays[city] = before.stays[city] ? { ...before.stays[city], updatedAt: t } : { ...after.stays[city]!, deleted: true, updatedAt: t };
    }
    const route = after.route === before.route ? now.route : { ...before.route, updatedAt: t };
    commit({ ...now, items, stays, route });
  };
}

function commit(next: Trip, said?: string) {
  const before = state.trip;
  put(next);
  sync.changed();
  if (said) notify(said, before ? undoOf(before, next) : undefined);
}

export function beginTrip(route: Omit<Route, 'updatedAt'>) {
  commit({ v: 1, id: newTripId(), route: { ...route, updatedAt: Date.now() }, items: {}, stays: {}, checks: {} });
  sync.start();
}

/** Anything that no longer fits goes back to the ideas list, and the message says so. */
export function moveTrip(route: Omit<Route, 'updatedAt'>) {
  if (!state.trip) return;
  const { trip, parked } = changeRoute(state.trip, route, stampAfter(state.trip));
  const moved =
    parked.length === 0 ? '' :
    parked.length === 1 ? ` “${parked[0].title}” no longer fits, so it’s in your saved ideas.` :
    ` ${parked.length} things no longer fit, so they’re in your saved ideas.`;
  commit(trip, `Your dates are changed.${moved}`);
}

/** Takes in a trip from a link or the other phone. */
export function openTrip(trip: Trip) {
  // Sends the last edit to the trip that is about to be replaced
  sync.stop();
  put(state.trip?.id === trip.id ? mergeTrips(state.trip, trip) : trip);
  sync.start();
  sync.changed();
}

/** Takes the trip off this device only. */
export function forgetTrip() {
  sync.stop();
  put(null);
}

type NewItem = Pick<PlanItem, 'date' | 'slot' | 'title'> & Partial<Pick<PlanItem, 'time' | 'note' | 'refId' | 'costCad' | 'url'>>;

export const fromRef = (ref: Place | TripEvent, date: string, slot: Slot): NewItem => ({
  date,
  slot,
  title: refTitle(ref),
  refId: ref.id,
  time: isEvent(ref) ? startOn(ref, date) : null,
  costCad: costForTwo(ref, state.rates),
  url: ref.officialUrl,
  // A concert hall is not a concert
  note: !isEvent(ref) && ref.kind === 'music' ? 'Check what’s playing that night, then book.' : '',
});

export function addItems(inputs: NewItem[], said: string) {
  if (!state.trip || !inputs.length) return;
  const t = stampAfter(state.trip);
  const items = { ...state.trip.items };
  inputs.forEach((input, i) => {
    const id = newItemId();
    items[id] = { id, time: null, note: '', refId: null, costCad: null, url: null, ...input, order: t + i, updatedAt: t, deleted: false };
  });
  commit({ ...state.trip, items }, said);
}

export function editItem(id: string, patch: Partial<Omit<PlanItem, 'id' | 'updatedAt'>>, said?: string) {
  const item = state.trip?.items[id];
  if (!state.trip || !item) return;
  const t = stampAfter(state.trip);
  // Moving something puts it last in its new spot
  const moved = (patch.date ?? item.date) !== item.date || (patch.slot ?? item.slot) !== item.slot;
  commit({ ...state.trip, items: { ...state.trip.items, [id]: { ...item, ...patch, order: moved ? t : item.order, updatedAt: t } } }, said);
}

export function removeItems(ids: string[], said: string) {
  if (!state.trip || !ids.length) return;
  const t = stampAfter(state.trip);
  const items = { ...state.trip.items };
  for (const id of ids) if (items[id]) items[id] = { ...items[id], deleted: true, updatedAt: t };
  commit({ ...state.trip, items }, said);
}

export function setStay(city: CityId, choice: Omit<StayChoice, 'updatedAt' | 'deleted'> | null, said: string) {
  if (!state.trip) return;
  const old = state.trip.stays[city];
  const t = stampAfter(state.trip);
  const next = choice ? { ...choice, updatedAt: t, deleted: false } : old && { ...old, updatedAt: t, deleted: true };
  if (next) commit({ ...state.trip, stays: { ...state.trip.stays, [city]: next } }, said);
}

export function setCheck(id: string, on: boolean) {
  if (state.trip) commit({ ...state.trip, checks: { ...state.trip.checks, [id]: { on, updatedAt: stampAfter(state.trip) } } });
}

export const refOf = (item: PlanItem) => findRef(item.refId);
