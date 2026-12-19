import { useId, type CSSProperties, type HTMLAttributes, type ReactNode, type SVGAttributes } from 'react';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { chartColor, chartPath, type ChartColor } from '../charts/colors';

/* -------------------------------------------------------------------------- */
/* Delta                                                                      */
/* -------------------------------------------------------------------------- */

export interface DeltaProps extends HTMLAttributes<HTMLSpanElement> {
  /**
   * What the change means, not which way it went. "Wait time ↓ 8%" is `good`.
   * good = green · bad = red · flat (default) = grey.
   */
  meaning?: 'good' | 'bad' | 'flat';
  /** Arrow direction. Defaults to up for good, down for bad, none for flat. */
  direction?: 'up' | 'down' | 'none';
}

/** Change indicator for KPIs: icon + value, coloured by meaning. */
export function Delta({ meaning = 'flat', direction, className, children, ...rest }: DeltaProps) {
  const dir = direction ?? (meaning === 'good' ? 'up' : meaning === 'bad' ? 'down' : 'none');
  const Icon = dir === 'up' ? TrendingUp : dir === 'down' ? TrendingDown : meaning === 'flat' ? null : Minus;
  return (
    <span className={cx('mn-delta', `mn-delta--${meaning}`, className)} {...rest}>
      {Icon && <Icon aria-hidden />}
      {children}
      {meaning !== 'flat' && <span className="u-sr">{meaning === 'good' ? ' (better)' : ' (worse)'}</span>}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Sparkline                                                                  */
/* -------------------------------------------------------------------------- */

export interface SparklineProps extends Omit<SVGAttributes<SVGSVGElement>, 'values' | 'color' | 'min' | 'max'> {
  /** At least two numbers, oldest first. */
  data: number[];
  /** Neutral (`--fg-secondary`) by default. Use a status colour only when the trend itself is a status. */
  color?: ChartColor;
  /** Soft fill under the line. Default true. */
  area?: boolean;
  /** Fix the domain (e.g. 0–100 for a rate) instead of fitting the data. */
  min?: number;
  max?: number;
}

const SPARK_W = 100;
const SPARK_H = 32;

/** Tiny trend line for a KPI tile. Decorative unless you give it an aria-label. */
export function Sparkline({ data, color = 'neutral', area = true, min, max, className, style, ...rest }: SparklineProps) {
  const d = chartPath(data, SPARK_W, SPARK_H, min, max);
  const labelled = rest['aria-label'] != null;
  return (
    <svg
      className={cx('mn-spark', className)}
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      preserveAspectRatio="none"
      style={{ ...(color !== 'neutral' ? ({ '--_c': chartColor(color) } as CSSProperties) : null), ...style }}
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      {...rest}
    >
      {area && d && <path className="mn-spark-area" d={`${d} V${SPARK_H} H0Z`} />}
      {d && <path d={d} />}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat                                                                       */
/* -------------------------------------------------------------------------- */

export interface StatProps extends HTMLAttributes<HTMLDivElement> {
  /** What is being measured (P2 label). */
  label: ReactNode;
  icon?: IconType;
  /** The number (P1 data). */
  value: ReactNode;
  /** Unit shown small after the value: "min", "%". */
  unit?: ReactNode;
  /** Usually a <Delta>. */
  delta?: ReactNode;
  /** Comparison text after the delta: "vs last Monday". */
  foot?: ReactNode;
  /** Numbers for a sparkline under the value. */
  spark?: number[];
  sparkColor?: ChartColor;
}

/** One KPI: label, big number, optional delta + comparison and sparkline. */
export function Stat({ label, icon: Icon, value, unit, delta, foot, spark, sparkColor, className, ...rest }: StatProps) {
  const labelId = useId();
  return (
    <div className={cx('mn-stat', className)} role="group" aria-labelledby={labelId} {...rest}>
      <span className="mn-stat-label" id={labelId}>
        {Icon && <Icon aria-hidden />}
        {label}
      </span>
      <span className="mn-stat-value">
        {value}
        {unit != null && <small>{unit}</small>}
      </span>
      {(delta != null || foot != null) && (
        <span className="mn-stat-foot">
          {delta}
          {foot}
        </span>
      )}
      {spark && spark.length > 1 && <Sparkline data={spark} color={sparkColor} />}
    </div>
  );
}

/** A bordered row of <Stat> tiles with hairline dividers; wraps on narrow screens. */
export function StatRow({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-stat-row', className)} {...rest}>
      {children}
    </div>
  );
}
