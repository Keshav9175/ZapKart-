/**
 * Small isometric drawing kit. Everything is given in 3D units and projected to SVG, so every
 * ZapKart illustration shares one angle, one line weight and one palette.
 *
 *   x runs to the lower right · y runs to the lower left · z runs up
 *
 * Draw far things first: whatever comes later is in front.
 */
export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

export const C = Math.cos(Math.PI / 6);
export const S = 0.5;

/** 3D point to screen point. */
export const iso = (x: number, y: number, z = 0): V2 => [(x - y) * C, (x + y) * S - z];

/** Illustration palette. Values live in styles/storefront.css. */
/** Lines. */
export const ink = 'var(--art-ink)';
/** Dark parts: wheels, belts, shadows inside things. */
export const dark = 'var(--art-dark)';
export const paper = 'var(--art-paper)';
export const stone = 'var(--art-stone)';
export const green = 'var(--art-green)';
export const deep = 'var(--art-deep)';
export const leaf = 'var(--art-leaf)';
export const mint = 'var(--art-mint)';
export const sun = 'var(--art-sun)';
export const clay = 'var(--art-clay)';

/** Hairline, to sit next to 1px component borders. */
export const LINE = 1;
export const n = (v: number) => Math.round(v * 10) / 10;
export const poly = (pts: readonly V2[]) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
export const area = (pts: readonly V2[]) => pts.reduce((sum, [x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return sum + x * b - a * y; }, 0);
/** All parts wound the same way, so overlapping pieces join into one filled shape. */
export const union = (parts: readonly (readonly V2[])[]) => parts.map((p) => poly(area(p) < 0 ? [...p].reverse() : p)).join('');

/* ------------------------------------------------------------------ Shapes */

export function rect(x: number, y: number, w: number, h: number, r = 0): V2[] {
  if (r === 0) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const corners: [number, number, number][] = [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]];
  return corners.flatMap(([cx, cy, from]) => Array.from({ length: 8 }, (_, i): V2 => { const a = ((from + (i * 90) / 7) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }));
}

export const circle = (cx: number, cy: number, r: number): V2[] => Array.from({ length: 44 }, (_, i): V2 => { const a = (i / 44) * Math.PI * 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

/** Turns "M0 0 L10 0 C…" (absolute M, L, C only) into points, for free-form outlines. */
export function trace(d: string): V2[] {
  const out: V2[] = [];
  for (const [, cmd, args] of d.matchAll(/([MLC])([^MLCZ]*)/g)) {
    const v = args.trim().split(/[\s,]+/).map(Number);
    if (cmd !== 'C') { out.push([v[0], v[1]]); continue; }
    const [x0, y0] = out[out.length - 1];
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, u = 1 - t;
      const at = (a: number, b: number, c: number, e: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * e;
      out.push([at(x0, v[0], v[2], v[4]), at(y0, v[1], v[3], v[5])]);
    }
  }
  return out;
}

/** Thin outline for flat artwork. */
export const line = { stroke: ink, strokeWidth: LINE, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** The ZapKart bolt, about 20 × 27. */
export const BOLT = 'M13 0L1 15H9L5 27L19 11H11L15 0Z';
