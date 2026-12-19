import type { HTMLAttributes, MouseEvent, ReactNode } from 'react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { useAppShell } from './AppShell';
import { resolveLink, type LinkLikeProps } from './link';

export interface RailProps extends HTMLAttributes<HTMLElement> {
  'aria-label'?: string;
}

/** Icon rail: product areas. Logo, add button, areas, separators, a spacer, then help and settings. */
export function Rail({ className, children, 'aria-label': label = 'Primary', ...rest }: RailProps) {
  return (
    <nav className={cx('mn-rail', className)} aria-label={label} {...rest}>
      {children}
    </nav>
  );
}

export interface RailLogoProps extends LinkLikeProps, Omit<HTMLAttributes<HTMLElement>, 'className'> {
  className?: string;
  /** Accessible name (default "ZapKart home"). */
  label?: string;
  /** Replace the ZapKart mark. */
  children?: ReactNode;
}

/** The product mark at the top of the rail. Links home when given `href` / `to`. */
export function RailLogo({ as, href, to, end, label = 'ZapKart home', className, children, ...rest }: RailLogoProps) {
  const isLink = as !== undefined || href !== undefined || to !== undefined;
  const { Tag, props } = isLink
    ? resolveLink({ as, href, to, end, base: 'mn-rail-logo', active: false, className })
    : { Tag: 'span' as const, props: { className: cx('mn-rail-logo', className) } };
  return (
    <Tag {...props} aria-label={label} {...rest}>
      {children ?? (
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="7" fill="currentColor" />
          <path d="M8 8h8l-8 8h8" style={{ stroke: 'var(--bg-surface)' }} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </Tag>
  );
}

export interface RailButtonProps extends LinkLikeProps, Omit<HTMLAttributes<HTMLElement>, 'className'> {
  className?: string;
  icon: IconType;
  /** Accessible name and tooltip text. */
  label: string;
  /** Show the label as a tooltip on hover (default true). */
  tooltip?: boolean;
  /** Current area. With `as={NavLink}` + `to`, leave unset and the router decides. */
  active?: boolean;
  /** Count in the corner, e.g. 24 or "9+". */
  badge?: ReactNode;
  /** Small blue dot: something new, no count. */
  dot?: boolean;
  /** add: the bordered "+" create button under the logo. */
  variant?: 'default' | 'add';
  disabled?: boolean;
}

/** One rail destination. Closes the mobile nav when chosen. */
export function RailButton({
  as, href, to, end, icon: Icon, label, tooltip = true, active, badge, dot, variant = 'default', className, onClick, ...rest
}: RailButtonProps) {
  const shell = useAppShell();
  const { Tag, props } = resolveLink({
    as, href, to, end, active, className: cx(variant === 'add' && 'mn-rail-btn--add', className), base: 'mn-rail-btn',
  });
  return (
    <Tag
      {...props}
      aria-label={label}
      data-tooltip={tooltip ? label : undefined}
      data-tooltip-pos={tooltip ? 'right' : undefined}
      onClick={(e: MouseEvent<HTMLElement>) => {
        onClick?.(e);
        shell?.setNavOpen(false);
      }}
      {...rest}
    >
      <Icon aria-hidden />
      {badge !== undefined && badge !== null && badge !== false && <span className="mn-rail-badge">{badge}</span>}
      {dot && <span className="mn-rail-dot" />}
    </Tag>
  );
}

/** Thin line between groups of rail buttons. */
export function RailSeparator({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('mn-rail-sep', className)} role="separator" {...rest} />;
}

/** Pushes the following rail buttons to the bottom (help, settings). */
export function RailSpacer({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('mn-rail-spacer', className)} aria-hidden {...rest} />;
}
