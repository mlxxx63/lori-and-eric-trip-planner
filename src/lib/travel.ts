import { practical, type TrainLine } from './practical';
import type { CityId } from './types';

export interface Train extends TrainLine {
  /** "About 2 hours 50 minutes" */
  time: string;
}

export function spell(minutes: number) {
  const m = Math.round(minutes / 10) * 10;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return `About ${h} hour${h === 1 ? '' : 's'}${rest ? ` ${rest} minutes` : ''}`;
}

/** Trains run both ways, so a pair matches in either direction, with its stations turned around to suit. */
export function trainBetween(from: CityId, to: CityId): Train | null {
  const t = practical.trains.find((x) => (x.from === from && x.to === to) || (x.from === to && x.to === from));
  if (!t) return null;
  const turned = t.from === from ? {} : { from, to, fromStation: t.toStation, toStation: t.fromStation };
  return { ...t, ...turned, time: spell(t.minutes) };
}
