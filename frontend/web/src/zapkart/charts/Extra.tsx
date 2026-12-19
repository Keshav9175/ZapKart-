import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';

/* -------------------------------------------------------------------- Funnel */

export interface FunnelStep {
  label: ReactNode;
  value: number;
}

export interface FunnelProps extends HTMLAttributes<HTMLDivElement> {
  steps: FunnelStep[];
  /** Format the figure. Default toLocaleString. */
  format?: (n: number) => string;
}

/** Conversion funnel: each step's bar is its share of the first step; the drop-off is labelled. */
export function Funnel({ steps, format = (n) => n.toLocaleString(), className, ...rest }: FunnelProps) {
  const top = steps[0]?.value || 1;
  return (
    <div className={cx('mn-funnel', className)} {...rest}>
      {steps.map((s, i) => {
        const pct = (s.value / top) * 100;
        const prev = steps[i - 1]?.value;
        return (
          <div key={i} className="mn-funnel-row">
            <span className="mn-funnel-label">{s.label}</span>
            <div className="mn-funnel-track">
              <span className="mn-funnel-bar" style={{ width: `${Math.max(2, pct)}%`, opacity: 1 - i * 0.12 }} />
            </div>
            <span className="mn-funnel-num">
              <strong>{format(s.value)}</strong>
              <span>{i === 0 ? '100%' : `${Math.round(pct)}%`}</span>
            </span>
            {prev != null && <span className="mn-funnel-drop">−{Math.round((1 - s.value / prev) * 100)}% from previous</span>}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------- Heatmap */

export interface HeatmapProps extends HTMLAttributes<HTMLDivElement> {
  rows: string[];
  cols: string[];
  /** values[row][col]. */
  values: number[][];
  /** Accessible summary. */
  label: string;
  format?: (n: number) => string;
}

/** Grid of intensities on one blue ramp (e.g. visits by weekday and hour). */
export function Heatmap({ rows, cols, values, label, format = String, className, ...rest }: HeatmapProps) {
  const max = Math.max(1, ...values.flat());
  return (
    <div className={cx('mn-heatmap', className)} role="img" aria-label={label} style={{ gridTemplateColumns: `auto repeat(${cols.length}, minmax(0, 1fr))` }} {...rest}>
      <span />
      {cols.map((c) => <span key={c} className="mn-heatmap-col">{c}</span>)}
      {rows.map((r, ri) => (
        <div key={r} className="mn-heatmap-row" style={{ display: 'contents' }}>
          <span className="mn-heatmap-rowlabel">{r}</span>
          {cols.map((c, ci) => {
            const v = values[ri]?.[ci] ?? 0;
            return <span key={c} className="mn-heatmap-cell" style={{ ['--_a' as string]: (0.08 + (v / max) * 0.92).toFixed(2) }} title={`${r} ${c}: ${format(v)}`} />;
          })}
        </div>
      ))}
    </div>
  );
}
