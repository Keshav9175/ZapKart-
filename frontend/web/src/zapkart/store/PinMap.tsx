import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { cx } from '../core/utils';
import { Button } from '../primitives/Button';

/** How far the map can be dragged from the middle, in pixels. */
const REACH = 150;
const STEP = 24;
const STREETS = ['10th Cross', '6th Main', '16th Cross', '80 Feet Road', '4th Cross', '13th Main', '2nd Cross', '8th Main', '12th Main'];

/** The street under the pin for a map position. */
export const streetAt = (x: number, y: number) => STREETS[(Math.round((x + REACH) / 100) % 3) * 3 + (Math.round((y + REACH) / 100) % 3)];

export interface PinMapProps {
  /** Called with the street under the pin after every move. */
  onStreet: (street: string) => void;
  /** Finds where the person is. The map goes back to the middle after it. */
  onLocate: () => Promise<void>;
  locating?: boolean;
  className?: string;
}

/** Sample map for the prototype. The pin stays in the middle and the map moves under it, by drag or arrow keys. */
export function PinMap({ onStreet, onLocate, locating, className }: PinMapProps) {
  const [at, setAt] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const clamp = (n: number) => Math.max(-REACH, Math.min(REACH, n));
  const move = (x: number, y: number) => { const next = { x: clamp(x), y: clamp(y) }; setAt(next); onStreet(streetAt(next.x, next.y)); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { x: e.clientX - at.x, y: e.clientY - at.y };
    setHeld(true);
  };
  const drag = (e: PointerEvent) => { if (from.current) move(e.clientX - from.current.x, e.clientY - from.current.y); };
  const up = () => { from.current = null; setHeld(false); };
  const keys = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] } as Record<string, [number, number]>)[e.key];
    if (!by) return;
    e.preventDefault();
    move(at.x + by[0], at.y + by[1]);
  };
  return (
    <div className={cx('mn-pinmap', held && 'is-held', className)}>
      <div className="mn-pinmap-view" role="application" tabIndex={0} aria-label="Map. Use the arrow keys to move the pin." onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}>
        <svg viewBox="0 0 900 900" style={{ transform: `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))` }} aria-hidden>
          <rect width="900" height="900" className="is-land" />
          <path className="is-park" d="M520 250h130v120H520zM180 560h150v90H180z" />
          <path className="is-water" d="M690 520q70-40 120 20t-10 110q-80 40-120-20t10-110z" />
          <path className="is-lane" d="M0 200h900M0 310h900M0 395h900M0 530h900M0 670h900M0 760h900M170 0v900M345 0v900M505 0v900M665 0v900M780 0v900" />
          <path className="is-road" d="M0 460h900M430 0v900M0 80l900 120" />
          <g><text x="460" y="464">80 Feet Road</text><text x="180" y="303">10th Cross</text><text x="520" y="665">4th Cross</text><text x="536" y="285">Park</text><text transform="translate(434 560) rotate(90)">12th Main</text></g>
        </svg>
      </div>
      <span className="mn-pinmap-pin" aria-hidden><em>Your order comes here</em><MapPin /></span>
      <Button size="sm" icon={LocateFixed} loading={locating} className="mn-pinmap-me" onClick={async () => { await onLocate(); move(0, 0); }}>Current location</Button>
    </div>
  );
}
