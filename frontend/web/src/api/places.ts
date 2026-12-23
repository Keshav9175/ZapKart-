/** The address map's questions to the API, which asks Google (its key never comes to the browser). */
import type { MapPoint, MapTools } from '@/zapkart';
import { api, ApiError } from './client';

/** The server's own words, except for "too many requests", which it says in code language. */
async function ask<T>(path: string, options?: Parameters<typeof api>[1]): Promise<T> {
  try {
    return await api<T>(path, options);
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) throw new ApiError(429, 'TOO_MANY', 'That was a lot of map searches. Try again in a few minutes.');
    throw error;
  }
}

const GEO_ERRORS: Record<number, string> = {
  1: 'Your browser doesn’t share your location with ZapKart. Allow it in the browser’s settings, or search for your area.',
  2: 'We couldn’t find where you are. Search for your area instead.',
  3: 'Finding you took too long. Try again, or search for your area.',
};

/** Points already asked for on this visit: the day's look-ups are few. */
const pinPoints = new Map<string, Promise<MapPoint>>();

export const mapTools: MapTools = {
  find: (q) => ask<{ places: { id: string; label: string; line: string }[] }>(`/places/search?q=${encodeURIComponent(q)}`).then((r) => r.places),
  pointOf: (id) => ask(`/places/${encodeURIComponent(id)}/point`),
  pointOfPincode: (pincode) => {
    const asked = pinPoints.get(pincode) ?? ask<MapPoint>(`/places/pincode/${pincode}`);
    pinPoints.set(pincode, asked);
    asked.catch(() => pinPoints.delete(pincode));
    return asked;
  },
  lookUp: (at) => ask('/places/look-up', { method: 'POST', body: at }),
  detect: () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(GEO_ERRORS[2]));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (error) => reject(new Error(GEO_ERRORS[error.code] ?? GEO_ERRORS[2])),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  }),
};
