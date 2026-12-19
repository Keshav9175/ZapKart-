import type { HTMLAttributes } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';

export interface IconBoxProps extends HTMLAttributes<HTMLSpanElement> {
  icon: IconType;
  /** neutral (default) · primary · ai · success · warning · danger. */
  tone?: 'neutral' | 'primary' | 'ai' | 'success' | 'warning' | 'danger';
  size?: 'md' | 'lg';
}

/** A small tile holding one icon. Used in fieldset titles, list rows and confirm dialogs. */
export function IconBox({ icon: Icon, tone = 'neutral', size = 'md', className, ...rest }: IconBoxProps) {
  return (
    <span className={cx('mn-icon-box', tone !== 'neutral' && `mn-icon-box--${tone}`, size === 'lg' && 'mn-icon-box--lg', className)} aria-hidden {...rest}>
      <Icon />
    </span>
  );
}
