import type { ElementType } from 'react';
import { cx } from '../core/utils';

/**
 * Props shared by navigation elements that can render as a link, a router link or a button.
 *
 * - `href` renders an `<a>`.
 * - `as={NavLink} to="/patients"` renders a react-router NavLink; leave `active` unset and the
 *   router decides the active state. With any other component (e.g. `Link`), pass `active`.
 * - Neither renders a `<button type="button">` (use `onClick`).
 */
export interface LinkLikeProps {
  /** Element or component to render, e.g. react-router's `NavLink`. */
  as?: ElementType;
  href?: string;
  /** Router destination, passed through to `as`. */
  to?: string;
  /** Router: match the path exactly (NavLink `end`). */
  end?: boolean;
}

interface Resolve extends LinkLikeProps {
  base: string;
  active?: boolean;
  className?: string;
}

/** Pick the element and its props for a link-like navigation item. */
export function resolveLink({ as, href, to, end, base, active, className }: Resolve): {
  Tag: ElementType;
  props: Record<string, unknown>;
} {
  const Tag: ElementType = as ?? (href !== undefined ? 'a' : 'button');
  const props: Record<string, unknown> = {};
  if (Tag === 'button') props.type = 'button';
  if (href !== undefined) props.href = href;
  if (to !== undefined) props.to = to;
  if (end !== undefined) props.end = end;
  if (as && to !== undefined && active === undefined) {
    // NavLink: let the router decide, it also sets aria-current.
    props.className = ({ isActive }: { isActive: boolean }) => cx(base, isActive && 'is-active', className);
  } else {
    props.className = cx(base, active && 'is-active', className);
    if (active && Tag !== 'button') props['aria-current'] = 'page';
    if (active && Tag === 'button') props['aria-current'] = 'true';
  }
  return { Tag, props };
}
