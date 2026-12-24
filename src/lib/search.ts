import { CITIES } from './data';
import type { CityId } from './types';

export interface Found {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

/** Looks up any place in or near a city in OpenStreetMap, through the free Photon service. */
export async function searchPlaces(city: CityId, text: string, signal: AbortSignal): Promise<Found[]> {
  const { lat, lng } = CITIES[city];
  const box = [lng - 0.75, lat - 0.5, lng + 0.75, lat + 0.5].map((n) => n.toFixed(2)).join();
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&lat=${lat}&lon=${lng}&bbox=${box}&limit=8&lang=en`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`search ${res.status}`);
  const { features } = (await res.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> }[];
  };
  const seen = new Set<string>();
  return features
    .filter((f) => f.properties.name)
    .map((f) => {
      const p = f.properties;
      const street = p.street && `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}`;
      return {
        name: p.name!,
        address: [street, p.district ?? p.locality, p.city ?? p.county].filter((x, i, all) => x && all.indexOf(x) === i).join(', '),
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0],
      };
    })
    .filter((f) => !seen.has(f.name + f.address) && seen.add(f.name + f.address))
    .slice(0, 5);
}
