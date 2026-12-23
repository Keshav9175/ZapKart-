import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import type { Pin, PinAddress, PlaceList } from './places.schemas.js';

interface GeocodePart { long_name: string; types: string[] }
interface GeocodeAnswer { status: string; results?: { address_components: GeocodePart[]; geometry?: { location: Pin } }[] }
interface SearchAnswer { suggestions?: { placePrediction?: { placeId: string; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } } }[] }
interface PlaceAnswer { location?: { latitude: number; longitude: number } }

/** Address lines are joined with commas, so a name must not bring its own. */
const plain = (name: string, max: number) => name.replace(/\s*,\s*/g, ' ').trim().slice(0, max);

/** Picks street, area, city and PIN code out of Google's answers. The first answer is the closest one to the pin. */
export function readAddress(results: { address_components: GeocodePart[] }[]): PinAddress | undefined {
  const parts = results.flatMap((r) => r.address_components);
  const find = (...types: string[]) => {
    for (const type of types) {
      const hit = parts.find((p) => p.types.includes(type));
      if (hit) return hit.long_name;
    }
    return '';
  };
  const pincode = find('postal_code').replace(/\s/g, '');
  if (!/^[1-9]\d{5}$/.test(pincode)) return undefined; // the sea, a forest, or another country
  const city = plain(find('locality', 'administrative_area_level_3', 'administrative_area_level_2'), 60);
  const area = plain(find('sublocality_level_1', 'sublocality', 'neighborhood'), 100) || city || pincode;
  const road = plain(find('route'), 200);
  const street = road && !/^unnamed/i.test(road) ? road : plain(find('sublocality_level_3', 'sublocality_level_2'), 200);
  return { street: street === area ? '' : street, area, city, pincode };
}

/**
 * Google Maps for the address form. The key stays here, never in the browser.
 * Google allows this key only 30 searches, 30 places and 30 pin look-ups a day (our own limit, so it stays free).
 * After that, or without a key, the website lets the shopper type the address instead.
 * Nothing Google answers is saved in a database. Only the points of PIN codes stay in memory for a day (Google allows 30 days).
 */
@Injectable()
export class PlacesService {
  private readonly logger = new Logger('Places');
  private readonly key?: string;
  private readonly pinPoints = new Map<string, { at: Pin; until: number }>();

  constructor(config: ConfigService<Env, true>) {
    this.key = config.get('GOOGLE_MAPS_API_KEY', { infer: true });
  }

  private unavailable(code: 'MAP_OFF' | 'MAP_LIMIT' | 'MAP_UNREACHABLE') {
    const message = code === 'MAP_LIMIT' ? 'Map search is used up for today. Pick your area from the list and type your street.'
      : 'Map search isn’t working right now. Pick your area from the list and type your street.';
    return new ServiceUnavailableException({ code, message });
  }

  /** The address (and so the key) is never written to the log. */
  private async ask<T>(what: string, url: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(8_000) });
    } catch (error) {
      this.logger.warn(`${what} failed: ${(error as Error).name}`);
      throw this.unavailable('MAP_UNREACHABLE');
    }
    if (res.status === 429) throw this.unavailable('MAP_LIMIT');
    if (!res.ok) {
      this.logger.warn(`${what} → ${res.status}`);
      throw this.unavailable('MAP_UNREACHABLE');
    }
    return (await res.json()) as T;
  }

  /** Names that match, without their point on the map: that is asked only for the one the shopper picks. */
  async search(q: string): Promise<PlaceList> {
    if (!this.key) throw this.unavailable('MAP_OFF');
    const data = await this.ask<SearchAnswer>('Place search', 'https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.key,
        'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat',
      },
      body: JSON.stringify({ input: q, includedRegionCodes: ['in'], languageCode: 'en' }),
    });
    return {
      places: (data.suggestions ?? []).flatMap(({ placePrediction: p }) => (p
        ? [{ id: p.placeId, label: p.structuredFormat?.mainText?.text ?? q, line: p.structuredFormat?.secondaryText?.text ?? '' }]
        : [])),
    };
  }

  /** Where a found place is on the map. Only the location is asked for: more fields cost more. */
  async pointOf(id: string): Promise<Pin> {
    if (!this.key) throw this.unavailable('MAP_OFF');
    const { location } = await this.ask<PlaceAnswer>('Place details', `https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, {
      headers: { 'X-Goog-Api-Key': this.key, 'X-Goog-FieldMask': 'location' },
    });
    if (!location) throw this.unavailable('MAP_UNREACHABLE');
    return { lat: location.latitude, lng: location.longitude };
  }

  private async geocode(what: string, question: Record<string, string>) {
    if (!this.key) throw this.unavailable('MAP_OFF');
    const query = new URLSearchParams({ ...question, language: 'en', region: 'in', key: this.key });
    const data = await this.ask<GeocodeAnswer>(what, `https://maps.googleapis.com/maps/api/geocode/json?${query}`);
    // Google sends these problems with status 200
    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') throw this.unavailable('MAP_LIMIT');
    if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
      this.logger.warn(`${what} → ${data.status}`);
      throw this.unavailable('MAP_UNREACHABLE');
    }
    return data.results ?? [];
  }

  /** The middle of a PIN code, so the map opens there and not in another city. */
  async pointOfPincode(pincode: string): Promise<Pin> {
    const known = this.pinPoints.get(pincode);
    if (known && known.until > Date.now()) return known.at;
    const results = await this.geocode('PIN code look-up', { components: `postal_code:${pincode}|country:IN` });
    // Google may answer with only "India" for a PIN code that doesn't exist
    const at = results.find((r) => r.address_components.some((p) => p.types.includes('postal_code') && p.long_name.replace(/\s/g, '') === pincode))?.geometry?.location;
    if (!at) throw new NotFoundException({ code: 'NO_PINCODE', message: `We can’t find the pincode ${pincode} on the map. Check the number.` });
    if (this.pinPoints.size >= 500) this.pinPoints.clear();
    this.pinPoints.set(pincode, { at: { lat: at.lat, lng: at.lng }, until: Date.now() + 86_400_000 });
    return { lat: at.lat, lng: at.lng };
  }

  /** Street, area and PIN code under the pin. */
  async lookUp({ lat, lng }: Pin): Promise<PinAddress> {
    const address = readAddress(await this.geocode('Pin look-up', { latlng: `${lat},${lng}` }));
    if (!address) throw new NotFoundException({ code: 'NO_ADDRESS_HERE', message: 'There is no address under the pin. Move it onto your building.' });
    return address;
  }
}
