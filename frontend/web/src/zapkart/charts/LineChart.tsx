import type { CSSProperties, HTMLAttributes } from 'react';
import { cx } from '../core/utils';
import { chartColor, chartPath, NEUTRAL_RAMP, type ChartColor } from './colors';
import { Legend } from './Legend';

export interface LineSeries {
  name: string;
  data: number[];
  color?: ChartColor;
}

export interface LineChartProps extends HTMLAttributes<HTMLDivElement> {
  /** One series (shortcut). */
  data?: number[];
  /** Several series sharing the x axis. */
  series?: LineSeries[];
  /** Name for the single-series shortcut (used in the accessible summary). */
  name?: string;
  /** X-axis labels, spread evenly from first to last point. */
  labels?: string[];
  /** Fix the y domain; otherwise it is fitted to the data (and band) with tidy ticks. */
  min?: number;
  max?: number;
  /** Shaded normal / goal range, e.g. [4, 7] for HbA1c. */
  band?: [number, number];
  /** Number of y ticks to aim for. Default 4. */
  ticks?: number;
  /** Show y-axis labels. Default true. */
  yAxis?: boolean;
  formatY?: (value: number) => string;
  /** Plot height in px (even). Default 160. */
  height?: number;
  /** Soft fill under the line. Default on for one series. */
  area?: boolean;
  /** Legend under the chart. Default on for two or more series. */
  legend?: boolean;
}

const W = 300;
const PAD = 8;

function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/**
 * Responsive SVG line chart with grid, y labels, x labels and an optional normal-range band.
 * Neutral by default; give `color` only when series must be told apart or the line is a status.
 */
export function LineChart({
  data, series, name = 'Value', labels, min, max, band, ticks = 4, yAxis = true, formatY, height = 160, area, legend,
  className, 'aria-label': ariaLabel, ...rest
}: LineChartProps) {
  const all: LineSeries[] = series ?? (data ? [{ name, data }] : []);
  const values = all.flatMap((s) => s.data).concat(band ?? []);
  const dataLo = Math.min(min ?? Infinity, values.length ? Math.min(...values) : 0);
  const dataHi = values.length ? Math.max(...values) : 1;
  const step = niceStep(Math.max((dataHi - dataLo) / Math.max(1, ticks - 1), Number.EPSILON) || 1);
  const lo = min ?? Math.floor(dataLo / step) * step;
  const hi = max ?? Math.max(Math.ceil(dataHi / step) * step, lo + step);
  const tickValues: number[] = [];
  for (let t = lo; t <= hi + step / 1000; t += step) tickValues.push(Math.round(t * 1e6) / 1e6);

  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo || 1)) * (height - PAD * 2);
  const fmt = formatY ?? ((v: number) => String(Math.round(v * 100) / 100));
  const multi = all.length > 1;
  const showArea = area ?? !multi;
  const showLegend = legend ?? multi;
  const colourOf = (s: LineSeries, i: number) =>
    s.color != null ? chartColor(s.color) : multi ? NEUTRAL_RAMP[Math.min(i, 2)] : chartColor('neutral');

  const summary = all
    .map((s) => (s.data.length ? `${s.name}: ${fmt(s.data[0])} to ${fmt(s.data[s.data.length - 1])}` : s.name))
    .join('; ');

  return (
    <div
      className={cx('mn-chart', !yAxis && 'mn-chart--no-y', className)}
      role="img"
      aria-label={ariaLabel ? `${ariaLabel}. ${summary}` : summary}
      {...rest}
    >
      {yAxis && (
        <div className="mn-chart-y" style={{ height }} aria-hidden>
          <span className="mn-chart-y-sizer">{tickValues.map(fmt).reduce((a, b) => (b.length > a.length ? b : a), '')}</span>
          {tickValues.map((t) => (
            <span key={t} style={{ top: y(t) - 8 }}>
              {fmt(t)}
            </span>
          ))}
        </div>
      )}
      <svg className="mn-line-chart" viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" style={{ height }} aria-hidden>
        {band && <rect className="band" x={0} y={y(Math.max(...band))} width={W} height={Math.abs(y(band[0]) - y(band[1]))} />}
        {tickValues.map((t) => (
          <line key={t} className="grid" x1={0} x2={W} y1={y(t)} y2={y(t)} vectorEffect="non-scaling-stroke" />
        ))}
        {all.map((s, i) => {
          const d = chartPath(s.data, W, height, lo, hi, PAD);
          const style = { '--_c': colourOf(s, i) } as CSSProperties;
          return (
            <g key={s.name} style={style}>
              {showArea && d && <path className="area" d={`${d} V${height} H0Z`} />}
              {d && <path className="line" d={d} />}
            </g>
          );
        })}
      </svg>
      {labels && labels.length > 0 && (
        <div className="mn-chart-x" aria-hidden>
          {labels.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </div>
      )}
      {showLegend && (
        <Legend className="mn-chart-legend" aria-hidden items={all.map((s, i) => ({ label: s.name, swatch: colourOf(s, i) }))} />
      )}
    </div>
  );
}
