import type { HTMLAttributes } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';

export type BadgeTone =
  | 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'ai'
  | 'outline' | 'solid' | 'solid-danger' | 'solid-primary';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Status tones only describe status. `ai` marks AI output only. `solid-danger` is for STAT-level urgency. */
  tone?: BadgeTone;
  icon?: IconType;
  size?: 'md' | 'lg';
  round?: boolean;
}

/** A short status label: Draft, Denied, AI draft. */
export function Badge({ tone = 'neutral', icon: Icon, size = 'md', round, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cx('mn-badge', tone !== 'neutral' && `mn-badge--${tone}`, size === 'lg' && 'mn-badge--lg', round && 'mn-badge--round', className)}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {children}
    </span>
  );
}
