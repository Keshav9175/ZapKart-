import type { MapPoint } from '@/zapkart/store/types';

/*
 * Loads Google's map script once, and only when a map is really shown (every shown map counts towards the daily limit).
 * The key is public by nature: Google accepts it only from our own website addresses.
 */
const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY;

/** false = no key in .env.local. The address form then works without a map. */
export const hasMap = Boolean(KEY);

/** The few parts of Google's library we use. */
export interface GoogleMap {
  getCenter(): { lat(): number; lng(): number } | undefined;
  setCenter(at: MapPoint): void;
  setZoom(zoom: number): void;
  addListener(event: 'idle' | 'dragstart' | 'dragend', run: () => void): { remove(): void };
}
type MapClass = new (box: HTMLElement, options: Record<string, unknown>) => GoogleMap;

declare global {
  interface Window {
    google?: { maps: { importLibrary(name: 'maps'): Promise<{ Map: MapClass }> } };
    gm_authFailure?: () => void;
    zapkartMapReady?: () => void;
  }
}

let loading: Promise<MapClass> | undefined;
let refused = false;
const listeners = new Set<() => void>();

/** Google refuses the key (wrong website, or the daily limit is reached). It says so only through this global function. */
export function onMapRefused(run: () => void): () => void {
  if (refused) run();
  listeners.add(run);
  return () => { listeners.delete(run); };
}

export function loadMap(): Promise<MapClass> {
  loading ??= new Promise<MapClass>((resolve, reject) => {
    if (!KEY) return reject(new Error('No map key'));
    window.gm_authFailure = () => { refused = true; listeners.forEach((run) => run()); };
    window.zapkartMapReady = () => { window.google?.maps.importLibrary('maps').then((lib) => resolve(lib.Map), reject); };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: KEY, v: 'quarterly', loading: 'async', callback: 'zapkartMapReady', language: 'en', region: 'IN' })}`;
    script.async = true;
    script.onerror = () => { script.remove(); loading = undefined; reject(new Error('The map didn’t load')); };
    document.head.append(script);
  });
  return loading;
}
