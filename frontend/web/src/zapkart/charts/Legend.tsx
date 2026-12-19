import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { chartColor, type ChartColor } from './colors';

export interface LegendItem {
  label: ReactNode;
  /** Series colour. Neutral by default. */
  color?: ChartColor;
  /** Raw CSS colour; wins over `color` (used by charts that build their own ramp). */
  swatch?: string;
  /** Value after the label ("42%"). */
  value?: ReactNode;
}

export interface LegendProps extends HTMLAttributes<HTMLUListElement> {
  items: LegendItem[];
  /** row (default, wraps) or column. */
  direction?: 'row' | 'column';
}

/** Swatch + label list explaining chart colours. Only needed with two or more series. */
export function Legend({ items, direction = 'row', className, style, ...rest }: LegendProps) {
  return (
    <ul className={cx('mn-legend', className)} style={direction === 'column' ? { flexDirection: 'column', ...style } : style} {...rest}>
      {items.map((it, i) => (
        <li key={i} style={{ '--_c': it.swatch ?? chartColor(it.color) } as CSSProperties}>
          {it.label}
          {it.value != null && <> {it.value}</>}
        </li>
      ))}
    </ul>
  );
}
