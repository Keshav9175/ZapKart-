import type { ReactNode, SVGAttributes } from 'react';
import { area, C, dark, deep, ink, iso, LINE, n, paper, poly, rect, S, stone, union, type V2, type V3 } from './iso';

/* ------------------------------------------------------------------- Solid */

interface Faces {
  top?: string;
  /** Side that faces the lower left. */
  left?: string;
  /** Side that faces the lower right. */
  right?: string;
}

export interface SolidProps extends Faces {
  /** Flat outline. Axis z: [x, y]. Axis y: [x, z]. Axis x: [y, z]. */
  shape: V2[];
  /** Direction the outline is pushed along. */
  axis?: 'x' | 'y' | 'z';
  from: number;
  to: number;
  line?: number;
}

/** Any flat outline pushed into a solid: boxes, discs, letters, a scooter body. */
export function Solid({ shape, axis = 'z', from, to, top = paper, left = stone, right = paper, line = LINE }: SolidProps) {
  const at = ([u, v]: V2, t: number) => (axis === 'z' ? iso(u, v, t) : axis === 'y' ? iso(u, t, v) : iso(t, u, v));
  const [capFill, uFill, vFill] = axis === 'z' ? [top, right, left] : axis === 'y' ? [left, right, top] : [right, left, top];
  const near = shape.map((p) => at(p, to));
  const far = shape.map((p) => at(p, from));
  const turn = Math.sign(area(shape)) || 1;

  const sides = shape.map((p, i) => {
    const q = shape[(i + 1) % shape.length];
    const j = (i + 1) % shape.length;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const normal: V2 = [((q[1] - p[1]) / len) * turn, (-(q[0] - p[0]) / len) * turn];
    return { i, quad: [near[i], near[j], far[j], far[i]], normal, seen: normal[0] + normal[1] > 0.001, depth: p[0] + p[1] + q[0] + q[1], fill: Math.abs(normal[0]) > Math.abs(normal[1]) ? uFill : vFill };
  });
  const edges = sides.filter((s, i) => {
    const before = sides[(i + sides.length - 1) % sides.length];
    const bend = s.normal[0] * before.normal[0] + s.normal[1] * before.normal[1];
    return s.seen !== before.seen || (s.seen && bend < 0.84);
  });
  const runs: { fill: string; quads: V2[][] }[] = [];
  for (const s of sides.filter((x) => x.seen).sort((a, b) => a.depth - b.depth)) {
    const last = runs[runs.length - 1];
    if (last?.fill === s.fill) last.quads.push(s.quad);
    else runs.push({ fill: s.fill, quads: [s.quad] });
  }
  const whole = union([near, far, ...sides.map((s) => s.quad)]);
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d={whole} fill={ink} stroke={ink} strokeWidth={line * 2} />
      {runs.map((r, i) => <path key={i} d={union(r.quads)} fill={r.fill} stroke={r.fill} strokeWidth={0.5} />)}
      <path d={edges.map(({ i }) => `M${n(near[i][0])} ${n(near[i][1])}L${n(far[i][0])} ${n(far[i][1])}`).join('')} stroke={ink} strokeWidth={line} fill="none" />
      <path d={poly(near)} fill={capFill} stroke={ink} strokeWidth={line} />
    </g>
  );
}

/** Upright box with optional rounded corners. `at` is its back corner. */
export function Box({ at: [x, y, z], size: [w, d, h], r = 0, ...faces }: { at: V3; size: V3; r?: number; line?: number } & Faces) {
  return <Solid shape={rect(x, y, w, d, r)} from={z} to={z + h} {...faces} />;
}

/* ----------------------------------------------------------------- OpenBox */

export interface OpenBoxProps {
  at: V3;
  size: V3;
  left?: string;
  right?: string;
  /** Inside walls. */
  inside?: string;
  insideShade?: string;
  /** Things standing inside. Their lower ends are hidden by the near walls. */
  children?: ReactNode;
}

/** Box without a lid: bags, crates, trolleys. */
export function OpenBox({ at: [x, y, z], size: [w, d, h], left = stone, right = paper, inside = deep, insideShade = dark, children }: OpenBoxProps) {
  const t = z + h;
  const m = Math.min(w, d);
  const [a, b, c, e, mid] = [iso(x, y, t), iso(x + w, y, t), iso(x + w, y + d, t), iso(x, y + d, t), iso(x + m, y + m, t)];
  const wide = w >= d;
  return (
    <g stroke={ink} strokeWidth={LINE} strokeLinejoin="round">
      <path d={poly(wide ? [a, mid, e] : [a, mid, c, e])} fill={insideShade} />
      <path d={poly(wide ? [a, b, c, mid] : [a, b, mid])} fill={inside} />
      <g stroke="none">{children}</g>
      <path d={poly([e, c, iso(x + w, y + d, z), iso(x, y + d, z)])} fill={left} />
      <path d={poly([c, b, iso(x + w, y, z), iso(x + w, y + d, z)])} fill={right} />
    </g>
  );
}

/* -------------------------------------------------------------- Round things */

export interface LatheProps {
  at: V3;
  /** [radius, height, colour of the band above it] from bottom to top. */
  rings: [radius: number, z: number, fill?: string][];
  cap?: string;
  shade?: string;
}

/** Round upright objects: bottles, jars, cans, coins, cones. */
export function Lathe({ at: [x, y, z], rings, cap = paper, shade = 'var(--art-shade)' }: LatheProps) {
  const ring = (r: number, h: number, a0 = 0, a1 = 360, steps = 72): V2[] => {
    const [cx, cy] = iso(x, y, z + h);
    return Array.from({ length: steps + 1 }, (_, i): V2 => { const a = ((a0 + ((a1 - a0) * i) / steps) * Math.PI) / 180; return [cx + r * 1.2247 * Math.cos(a), cy + r * 0.7071 * Math.sin(a)]; });
  };
  const bands = rings.slice(0, -1).map(([r, h, fill = paper], i) => {
    const [r2, h2] = rings[i + 1];
    return { fill, body: [ring(r, h), ring(r2, h2), [...ring(r, h, 0, 180), ...ring(r2, h2, 180, 0)]], shade: [...ring(r, h, 0, 58, 12), ...ring(r2, h2, 58, 0, 12)], rim: ring(r, h, 0, 180) };
  });
  const [topR, topH] = rings[rings.length - 1];
  return (
    <g strokeLinejoin="round">
      <path d={union(bands.flatMap((b) => b.body))} fill={ink} stroke={ink} strokeWidth={LINE * 2} />
      {bands.map((b, i) => (
        <g key={i}>
          <path d={union(b.body)} fill={b.fill} />
          <path d={poly(b.shade)} fill={shade} />
          {i > 0 && b.fill !== bands[i - 1].fill && <path d={`M${b.rim.map(([px, py]) => `${n(px)} ${n(py)}`).join('L')}`} fill="none" stroke={ink} strokeWidth={LINE} />}
        </g>
      ))}
      <path d={poly(ring(topR, topH))} fill={cap} stroke={ink} strokeWidth={LINE} />
    </g>
  );
}

/** A ball seen from the same angle: fruit, tree crowns, helmets. */
export function Ball({ at, r, fill, shine = true }: { at: V3; r: number; fill: string; shine?: boolean }) {
  const [x, y] = iso(...at);
  return (
    <g>
      <circle cx={n(x)} cy={n(y)} r={r} fill={fill} stroke={ink} strokeWidth={LINE} />
      {shine && <path d={`M${n(x - r * 0.62)} ${n(y - r * 0.1)}A${n(r * 0.64)} ${n(r * 0.64)} 0 0 1 ${n(x - r * 0.1)} ${n(y - r * 0.62)}`} stroke={paper} strokeWidth={Math.max(1.2, r * 0.1)} strokeLinecap="round" fill="none" />}
    </g>
  );
}

/** Rounded rod through 3D points: handles, posts, arms, legs. */
export function Tube({ points, r, fill, line = LINE }: { points: V3[]; r: number; fill: string; line?: number }) {
  const d = `M${points.map((p) => iso(...p).map(n).join(' ')).join('L')}`;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={ink} strokeWidth={r * 2 + line * 2} />
      <path d={d} stroke={fill} strokeWidth={r * 2} />
    </g>
  );
}

/* ------------------------------------------------------------ Flat artwork */

const planes = { top: [C, S, -C, S], left: [C, S, 0, 1], right: [C, -S, 0, 1] } as const;

/**
 * Lays flat artwork on a face. Inside, x goes right along the face and y goes down.
 * `at` is the corner that reads as top left: for `right` that is the near edge of the face.
 */
export function Face({ plane, at, children, ...rest }: { plane: keyof typeof planes; at: V3; children: ReactNode } & SVGAttributes<SVGGElement>) {
  const [ox, oy] = iso(...at);
  return <g transform={`matrix(${planes[plane].map((v) => v.toFixed(4)).join(' ')} ${n(ox)} ${n(oy)})`} {...rest}>{children}</g>;
}

/** Flat shape through 3D points. */
export function Flat({ points, ...rest }: { points: V3[] } & Omit<SVGAttributes<SVGPathElement>, 'points'>) {
  return <path d={poly(points.map((p) => iso(...p)))} strokeLinejoin="round" {...rest} />;
}

/** Moves its children in 3D. */
export function Move({ by, children }: { by: V3; children: ReactNode }) {
  const [x, y] = iso(...by);
  return <g transform={`translate(${n(x)} ${n(y)})`}>{children}</g>;
}
