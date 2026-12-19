/**
 * Series colours for charts, sparklines and legends.
 *
 * - `neutral` (default): one series, nothing to call out. Uses `--fg-secondary`.
 * - `muted`: background series, "rest of", or an incomplete period.
 * - `primary`: the one series or bar the user selected or is looking at.
 * - `success` / `warning` / `danger`: only when the series itself is a status.
 * - `1`–`6`: the categorical sequence (`--chart-1…6`), only when two or more series
 *   must be told apart. Never pick a categorical colour to decorate a single series.
 */
export type ChartColor = 'neutral' | 'muted' | 'primary' | 'success' | 'warning' | 'danger' | 1 | 2 | 3 | 4 | 5 | 6;

const MAP: Record<Exclude<ChartColor, number>, string> = {
  neutral: 'var(--fg-secondary)',
  muted: 'var(--bg-muted)',
  primary: 'var(--primary)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
};

/** CSS colour value for a chart colour name. */
export function chartColor(c: ChartColor = 'neutral'): string {
  return typeof c === 'number' ? `var(--chart-${c})` : MAP[c];
}

/**
 * Neutral ramp for part-to-whole charts (donut) when no colours are given:
 * darkest for the largest share, fading to the muted track.
 */
export const NEUTRAL_RAMP = ['var(--fg)', 'var(--fg-tertiary)', 'var(--fg-disabled)', 'var(--border-strong)', 'var(--bg-muted)'];

/** SVG path through `data`, spread across `w`, fitted to `h` with `pad` units top and bottom. */
export function chartPath(data: number[], w: number, h: number, min?: number, max?: number, pad = 2): string {
  if (data.length === 0) return '';
  const lo = min ?? Math.min(...data);
  const hi = max ?? Math.max(...data);
  const span = hi - lo || 1;
  const step = data.length > 1 ? w / (data.length - 1) : 0;
  const r = (n: number) => Math.round(n * 100) / 100;
  return data
    .map((v, i) => `${i ? 'L' : 'M'}${r(i * step)} ${r(pad + (1 - (v - lo) / span) * (h - pad * 2))}`)
    .join(' ');
}
