import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { chartColor, type ChartColor } from './colors';

export interface BarDatum {
  label: string;
  value: number;
  /** Override the bar colour for this row (e.g. `primary` for the row in focus). */
  color?: ChartColor;
  /** Text shown at the end instead of the raw value ("$12.4k"). */
  display?: ReactNode;
}

export interface BarListProps extends Omit<HTMLAttributes<HTMLDivElement>, 'color'> {
  data: BarDatum[];
  /** Scale maximum. Defaults to the largest value. */
  max?: number;
  /** Colour for every bar. Neutral by default. */
  color?: ChartColor;
  /** Format the trailing value. */
  format?: (value: number) => ReactNode;
}

/** Horizontal bars with a label and value: ranking and part-of-total by category. */
export function BarList({ data, max, color = 'neutral', format, className, ...rest }: BarListProps) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <div className={cx('mn-bars', className)} role="list" {...rest}>
      {data.map((d) => {
        const pct = Math.max(0, Math.min(100, (d.value / top) * 100));
        const shown = d.display ?? (format ? format(d.value) : d.value.toLocaleString());
        return (
          <div className="mn-bar-row" role="listitem" key={d.label}>
            <span>{d.label}</span>
            <div className="mn-bar-track" aria-hidden>
              <i style={{ '--v': `${pct}%`, '--_c': chartColor(d.color ?? color) } as CSSProperties} />
            </div>
            <b>{shown}</b>
          </div>
        );
      })}
    </div>
  );
}
