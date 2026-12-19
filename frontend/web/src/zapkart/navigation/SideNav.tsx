import { useId, type ComponentProps, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { ChevronLeft, Search } from 'lucide-react';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { useAppShell } from './AppShell';
import { resolveLink, type LinkLikeProps } from './link';

export interface SideNavProps extends HTMLAttributes<HTMLElement> {
  'aria-label'?: string;
}

/** Sections inside a module (settings, inbox folders). Sits between the Rail and Main. */
export function SideNav({ className, children, ...rest }: SideNavProps) {
  return (
    <aside className={cx('mn-sidenav', className)} {...rest}>
      {children}
    </aside>
  );
}

/** Module name at the top of the side nav. Put a <SideNavBack> inside for a back link. */
export function SideNavHead({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cx('mn-sidenav-head', className)} {...rest}>
      {children}
    </div>
  );
}

export interface SideNavBackProps extends LinkLikeProps, Omit<HTMLAttributes<HTMLElement>, 'className'> {
  className?: string;
  children: ReactNode;
}

/** "‹ Settings" back link inside SideNavHead. */
export function SideNavBack({ as, href, to, end, className, children, ...rest }: SideNavBackProps) {
  const { Tag, props } = resolveLink({ as, href, to, end, base: 'mn-sidenav-back', active: false, className });
  return (
    <Tag {...props} {...rest}>
      <ChevronLeft aria-hidden />
      {children}
    </Tag>
  );
}

export interface SideNavSearchProps extends ComponentProps<'input'> {
  'aria-label'?: string;
}

/** Filter box under the side nav head. */
export function SideNavSearch({ className, placeholder = 'Search', 'aria-label': label, type = 'search', ref, ...rest }: SideNavSearchProps) {
  return (
    <div className={cx('mn-input-group', className)}>
      <Search aria-hidden />
      <input ref={ref} className="mn-input" type={type} placeholder={placeholder} aria-label={label ?? placeholder} {...rest} />
    </div>
  );
}

export interface NavGroupProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** P4 group label. */
  title?: ReactNode;
  /** Render as <details> so the title collapses the group. */
  collapsible?: boolean;
  /** Initial open state when collapsible (default true). */
  defaultOpen?: boolean;
}

/** A titled group of NavItems. Use `collapsible` for long settings lists. */
export function NavGroup({ title, collapsible, defaultOpen = true, className, children, ...rest }: NavGroupProps) {
  const titleId = useId();
  if (collapsible) {
    return (
      <details className={cx('mn-nav-group', className)} open={defaultOpen} {...rest}>
        <summary>{title}</summary>
        {children}
      </details>
    );
  }
  return (
    <div className={cx('mn-nav-group', className)} role="group" aria-labelledby={title ? titleId : undefined} {...rest}>
      {title && <div className="mn-nav-group-title" id={titleId}>{title}</div>}
      {children}
    </div>
  );
}

/** A group label on its own, for several labelled runs inside one NavGroup. */
export function NavGroupTitle({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cx('mn-nav-group-title', className)} {...rest}>
      {children}
    </div>
  );
}

export interface NavItemProps extends LinkLikeProps, Omit<HTMLAttributes<HTMLElement>, 'className'> {
  className?: string;
  icon?: IconType;
  /** Current page. With `as={NavLink}` + `to`, leave unset and the router decides. */
  active?: boolean;
  /** Count on the right. */
  count?: number | string;
  /** danger: the count needs action now (critical results). */
  countTone?: 'neutral' | 'primary' | 'danger';
  /** Anything on the right instead of a count, e.g. <Badge tone="primary">New</Badge>. */
  badge?: ReactNode;
  disabled?: boolean;
}

/** One side-nav destination: a link, a router NavLink or a button. Closes the mobile nav when chosen. */
export function NavItem({
  as, href, to, end, icon: Icon, active, count, countTone = 'neutral', badge, className, onClick, children, ...rest
}: NavItemProps) {
  const shell = useAppShell();
  const { Tag, props } = resolveLink({ as, href, to, end, active, className, base: 'mn-nav-item' });
  return (
    <Tag
      {...props}
      onClick={(e: MouseEvent<HTMLElement>) => {
        onClick?.(e);
        shell?.setNavOpen(false);
      }}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {children}
      {count !== undefined && <span className={cx('mn-count', countTone !== 'neutral' && `mn-count--${countTone}`)}>{count}</span>}
      {badge}
    </Tag>
  );
}
