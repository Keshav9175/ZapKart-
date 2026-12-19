import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { chartColor, type ChartColor } from './colors';

export interface ColumnDatum {
  label: string;
  value: number;
  color?: ChartColor;
  /** Grey column for an incomplete period (this month so far). */
  muted?: boolean;
}

export interface ColumnChartProps extends Omit<HTMLAttributes<HTMLDivElement>, 'color'> {
  data: ColumnDatum[];
  /** Scale maximum. Defaults to the largest value. */
  max?: number;
  /** Colour for every column. Neutral by default. */
  color?: ChartColor;
  /** Plot height in px (even). Default 140. */
  height?: number;
  /** Format values for the accessible labels and tooltips. */
  format?: (value: number) => ReactNode;
}

/** Vertical columns over time (one series). Mark an unfinished period `muted`. */
export function ColumnChart({ data, max, color = 'neutral', height, format, className, ...rest }: ColumnChartProps) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  const fmt = (v: number) => (format ? format(v) : v.toLocaleString());
  return (
    <div className={cx('mn-column-chart', className)} {...rest}>
      <div className="mn-columns" role="list" style={height ? { height } : undefined}>
        {data.map((d) => {
          const pct = Math.max(0, Math.min(100, (d.value / top) * 100));
          const text = `${d.label}: ${String(fmt(d.value))}${d.muted ? ' (so far)' : ''}`;
          return (
            <div key={d.label} role="listitem" aria-label={text} title={text}>
              <i
                className={d.muted ? 'is-muted' : undefined}
                style={{ '--v': `${pct}%`, ...(d.muted ? null : { '--_c': chartColor(d.color ?? color) }) } as CSSProperties}
              />
            </div>
          );
        })}
      </div>
      <div className="mn-col-labels u-mt-1" aria-hidden>
        {data.map((d) => (
          <span key={d.label}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}
