import type { HTMLAttributes } from 'react';
import { cx } from '../core/utils';

export interface CountProps extends HTMLAttributes<HTMLSpanElement> {
  /** neutral (default) · primary (unread, needs you) · danger (overdue, critical). */
  tone?: 'neutral' | 'primary' | 'danger';
  /** Render as a bare 8px dot with no number. Pass an aria-label. */
  dot?: boolean;
}

/** A number next to a label: "Inbox 12". Cap long numbers yourself ("99+"). */
export function Count({ tone = 'neutral', dot, className, children, ...rest }: CountProps) {
  return (
    <span
      className={cx('mn-count', tone !== 'neutral' && `mn-count--${tone}`, dot && 'mn-count--dot', className)}
      role={dot ? 'img' : undefined}
      {...rest}
    >
      {dot ? null : children}
    </span>
  );
}

export type DotTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai';

export interface DotProps extends HTMLAttributes<HTMLSpanElement> {
  /** neutral (default) · primary = new / unread · status tones for status · ai for AI only. */
  tone?: DotTone;
}

/** An 8px dot. Give it an aria-label when it carries meaning on its own ("Unread"). */
export function Dot({ tone = 'neutral', className, ...rest }: DotProps) {
  const labelled = rest['aria-label'] != null;
  return (
    <span
      className={cx('mn-dot', tone === 'neutral' ? 'mn-dot--neutral' : tone !== 'primary' && `mn-dot--${tone}`, className)}
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      {...rest}
    />
  );
}

export interface StatusProps extends HTMLAttributes<HTMLSpanElement> {
  /** Queue and workflow state. neutral (default) = not started · primary = in progress · status tones for outcomes. */
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'ai';
}

/** A state shown as a soft coloured badge: Active, Invited, Paused. The colour follows the tone. */
export function Status({ tone = 'neutral', className, children, ...rest }: StatusProps) {
  return (
    <span className={cx('mn-badge', `mn-badge--${tone}`, className)} {...rest}>
      {children}
    </span>
  );
}
