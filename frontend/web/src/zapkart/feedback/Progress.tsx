import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { cx } from '../core/utils';
import { Spinner } from './Spinner';

/** primary (default) = neutral progress · success / warning / danger = status · ai = AI work in progress. */
export type ProgressTone = 'primary' | 'success' | 'warning' | 'danger' | 'ai';

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);

export interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  /** Current value, 0 to `max`. */
  value: number;
  /** Default 100. */
  max?: number;
  tone?: ProgressTone;
  /** sm 4 · md 6 (default) · lg 10 px tall. */
  size?: 'sm' | 'md' | 'lg';
  /** Accessible name, e.g. "Chart import". Required unless the bar is labelled by nearby text via aria-labelledby. */
  label?: string;
}

/** Determinate progress bar with role="progressbar". */
export function Progress({ value, max = 100, tone = 'primary', size = 'md', label, className, style, ...rest }: ProgressProps) {
  const v = clamp(value, max);
  const pct = max > 0 ? (v / max) * 100 : 0;
  return (
    <div
      className={cx('mn-progress', tone !== 'primary' && `mn-progress--${tone}`, size !== 'md' && `mn-progress--${size}`, className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={v}
      aria-label={label}
      style={style}
      {...rest}
    >
      <span style={{ '--v': `${pct}%` } as CSSProperties} />
    </div>
  );
}

export interface RingProps extends HTMLAttributes<HTMLDivElement> {
  /** Percent, 0–100. */
  value: number;
  tone?: ProgressTone;
  /** Centre text. Defaults to "{value}%". */
  children?: ReactNode;
  label?: string;
}

const TONE_VAR: Record<ProgressTone, string> = {
  primary: 'var(--primary)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
  ai: 'var(--ai)',
};

/** 44 px circular progress for a single score inside a card or row. */
export function Ring({ value, tone = 'primary', children, label, className, style, ...rest }: RingProps) {
  const v = Math.round(clamp(value, 100));
  return (
    <div
      className={cx('mn-ring', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      aria-label={label}
      style={{ '--v': v, '--_c': TONE_VAR[tone], ...style } as CSSProperties}
      {...rest}
    >
      {children ?? `${v}%`}
    </div>
  );
}

export interface SegmentsProps extends HTMLAttributes<HTMLDivElement> {
  /** Completed segments. */
  value: number;
  /** Total segments. */
  total: number;
  tone?: ProgressTone;
  label?: string;
}

/** Step progress for short, countable flows (onboarding, outreach steps sent). */
export function Segments({ value, total, tone = 'primary', label, className, style, ...rest }: SegmentsProps) {
  const v = clamp(Math.round(value), total);
  return (
    <div
      className={cx('mn-segments', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={v}
      aria-valuetext={`${v} of ${total}`}
      aria-label={label}
      style={(tone !== 'primary' ? { '--_c': TONE_VAR[tone], ...style } : style) as CSSProperties}
      {...rest}
    >
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx(i < v && 'is-on')} />
      ))}
    </div>
  );
}

export interface HealthBarProps extends HTMLAttributes<HTMLSpanElement> {
  /** success (default) · warning · danger. */
  tone?: 'success' | 'warning' | 'danger';
  /** Accessible name, e.g. "Eligibility: active". */
  label?: string;
}

/** Compact 44 px status bar for table cells (eligibility, sync health). Pair with a text label. */
export function HealthBar({ tone = 'success', label, className, ...rest }: HealthBarProps) {
  return (
    <span
      className={cx('mn-health', tone !== 'success' && `mn-health--${tone}`, className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    />
  );
}

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
  /** CSS width, e.g. "40%" or 120. Default 100%. */
  width?: number | string;
  /** CSS height. Default 12 px (circles default to their width). */
  height?: number | string;
  circle?: boolean;
}

/** Shimmering placeholder that mirrors the shape of content still loading. */
export function Skeleton({ width, height, circle, className, style, ...rest }: SkeletonProps) {
  return (
    <span
      className={cx('mn-skeleton', circle && 'mn-skeleton--circle', className)}
      aria-hidden
      style={{ width, height: height ?? (circle ? width : undefined), flex: circle ? 'none' : undefined, ...style }}
      {...rest}
    />
  );
}

export interface LoadingOverlayProps extends HTMLAttributes<HTMLDivElement> {
  /** Show the veil and spinner. Default true. */
  loading?: boolean;
  /** Spinner label for screen readers. */
  label?: string;
}

/** Veils a region that is refreshing while keeping its last content visible underneath. */
export function LoadingOverlay({ loading = true, label = 'Loading', className, children, ...rest }: LoadingOverlayProps) {
  return (
    <div className={cx(loading && 'mn-loading', className)} aria-busy={loading || undefined} {...rest}>
      {loading && <Spinner size="lg" label={label} />}
      {children}
    </div>
  );
}
