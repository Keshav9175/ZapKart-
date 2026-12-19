import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { chartColor, NEUTRAL_RAMP, type ChartColor } from './colors';
import { Legend } from './Legend';

export interface DonutSegment {
  label: string;
  value: number;
  /** Segment colour. When no segment has one, a neutral ramp is used (darkest = largest). */
  color?: ChartColor;
}

export interface DonutProps extends HTMLAttributes<HTMLDivElement> {
  /** Segments, largest first. Keep it to four or fewer; group the rest as "Other". */
  data: DonutSegment[];
  /** Whole amount. If larger than the sum, the remainder shows as the muted track. */
  total?: number;
  /** Big number in the centre. */
  value?: ReactNode;
  /** Small caption under the centre value ("claims"). */
  caption?: ReactNode;
  /** Label for the remainder when `total` exceeds the sum. Default "Other". */
  restLabel?: string;
  /** Show a legend with percentages beside the ring. */
  legend?: boolean;
}

/** Part-to-whole ring (120px) with a centre value. Use for 2–4 parts; use <BarList> beyond that. */
export function Donut({ data, total, value, caption, legend, restLabel = 'Other', className, 'aria-label': ariaLabel, ...rest }: DonutProps) {
  const sum = data.reduce((s, d) => s + d.value, 0);
  const whole = Math.max(total ?? sum, 1);
  const anyColor = data.some((d) => d.color != null);
  const colours = data.map((d, i) => (anyColor ? chartColor(d.color ?? 'muted') : NEUTRAL_RAMP[Math.min(i, NEUTRAL_RAMP.length - 2)]));

  let at = 0;
  const stops = data.map((d, i) => {
    const from = at;
    at += (d.value / whole) * 100;
    return `${colours[i]} ${from.toFixed(2)}% ${at.toFixed(2)}%`;
  });
  const background = `conic-gradient(${[...stops, `var(--bg-muted) ${at.toFixed(2)}% 100%`].join(', ')})`;
  const pct = (v: number) => `${Math.round((v / whole) * 100)}%`;
  const summary = data.map((d) => `${d.label} ${pct(d.value)}`).join(', ');

  const ring = (
    <div className={cx('mn-donut', !legend && className)} role="img" aria-label={ariaLabel ? `${ariaLabel}: ${summary}` : summary} style={{ background }} {...(legend ? {} : rest)}>
      {(value != null || caption != null) && (
        <span aria-hidden>
          {value}
          {caption != null && <small>{caption}</small>}
        </span>
      )}
    </div>
  );

  if (!legend) return ring;
  return (
    <div className={cx('u-row u-gap-6 u-wrap', className)} {...rest}>
      {ring}
      <Legend
        direction="column"
        aria-hidden
        items={[
          ...data.map((d, i) => ({ label: d.label, swatch: colours[i], value: pct(d.value) })),
          ...(total != null && total > sum ? [{ label: restLabel, swatch: 'var(--bg-muted)', value: pct(total - sum) }] : []),
        ]}
      />
    </div>
  );
}
