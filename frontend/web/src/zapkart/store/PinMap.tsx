import { useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { loadMap, onMapRefused, type GoogleMap } from '@/maps/google-maps';
import { cx } from '../core/utils';
import { Button } from '../primitives/Button';
import type { MapPoint } from './types';

export interface PinMapProps {
  /** Where the map looks. A new object moves the map there. */
  center: MapPoint;
  /** 17 shows single buildings, 12 a whole city. */
  zoom?: number;
  /** The point under the pin, after every move. */
  onMove: (at: MapPoint) => void;
  /** Finds where the person is. */
  onLocate: () => void;
  locating?: boolean;
  /** The map can't be shown: no internet, or the daily limit is reached. */
  onFail: () => void;
  className?: string;
}

/** Google map. The pin stays in the middle and the map moves under it, by drag or arrow keys. */
export function PinMap({ center, zoom = 17, onMove, onLocate, locating, onFail, className }: PinMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap>(undefined);
  const [held, setHeld] = useState(false);
  const [ready, setReady] = useState(false);
  // The newest props, for listeners that are added only once
  const now = useRef({ center, zoom, onMove, onFail });
  now.current = { center, zoom, onMove, onFail };

  useEffect(() => {
    let live = true;
    const off = onMapRefused(() => { if (live) now.current.onFail(); });
    const listeners: { remove(): void }[] = [];
    loadMap().then((GMap) => {
      if (!live || !box.current) return;
      const made = new GMap(box.current, {
        center: now.current.center, zoom: now.current.zoom, disableDefaultUI: true, zoomControl: true,
        clickableIcons: false, gestureHandling: 'greedy', keyboardShortcuts: true,
      });
      map.current = made;
      listeners.push(
        made.addListener('idle', () => { setReady(true); const c = made.getCenter(); if (c) now.current.onMove({ lat: c.lat(), lng: c.lng() }); }),
        made.addListener('dragstart', () => setHeld(true)),
        made.addListener('dragend', () => setHeld(false)),
      );
    }, () => { if (live) now.current.onFail(); });
    return () => { live = false; off(); listeners.forEach((l) => l.remove()); map.current = undefined; };
  }, []);

  useEffect(() => { map.current?.setCenter(center); map.current?.setZoom(zoom); }, [center, zoom]);

  return (
    <div className={cx('mn-pinmap', held && 'is-held', className)}>
      <div ref={box} className="mn-pinmap-view" role="region" aria-label="Map. Use the arrow keys to move it under the pin." />
      {ready && <span className="mn-pinmap-pin" aria-hidden><em>Your order comes here</em><MapPin /></span>}
      <Button size="sm" icon={LocateFixed} loading={locating} className="mn-pinmap-me" onClick={onLocate}>Current location</Button>
    </div>
  );
}
