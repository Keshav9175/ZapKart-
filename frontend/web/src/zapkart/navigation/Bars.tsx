import type { HTMLAttributes, ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx } from '../core/utils';
import { Button } from '../primitives/Button';

export interface NavbarProps extends HTMLAttributes<HTMLElement> {
  /** Logo or clinic name, e.g. <Logo mark={false}>Northside Care</Logo>. */
  brand?: ReactNode;
  /** Plain links (`<a>` or router `<Link>`), rendered in `.mn-navbar-links`. */
  links?: ReactNode;
  /** Right-aligned buttons: sign in, the main call to action. */
  actions?: ReactNode;
  'aria-label'?: string;
}

/** Horizontal top navigation for patient portals and marketing pages (not the clinician app). */
export function Navbar({ brand, links, actions, className, children, 'aria-label': label = 'Main', ...rest }: NavbarProps) {
  return (
    <nav className={cx('mn-navbar', className)} aria-label={label} {...rest}>
      {brand}
      {links && <div className="mn-navbar-links">{links}</div>}
      {children}
      <span className="mn-spacer" />
      {actions}
    </nav>
  );
}

export interface BulkBarProps extends HTMLAttributes<HTMLDivElement> {
  /** Number of selected rows. The bar renders nothing at 0. */
  count: number;
  /** Text after the count (default "selected"). */
  noun?: ReactNode;
  /** Fixed to the bottom centre of the viewport, for long tables. */
  floating?: boolean;
  /** Shows a ✕ that clears the selection. */
  onClear?: () => void;
  clearLabel?: string;
}

/** Actions for the current selection. Children are ghost buttons (size sm). */
export function BulkBar({ count, noun = 'selected', floating, onClear, clearLabel = 'Clear selection', className, children, ...rest }: BulkBarProps) {
  if (count <= 0) return null;
  return (
    <div className={cx('mn-bulkbar', floating && 'mn-bulkbar--float', className)} role="region" aria-label="Bulk actions" {...rest}>
      <span aria-live="polite">
        <strong>{count}</strong> {noun}
      </span>
      <span className="mn-divider mn-divider--v" aria-hidden />
      {children}
      {onClear && <Button variant="ghost" size="sm" iconOnly icon={X} aria-label={clearLabel} onClick={onClear} />}
    </div>
  );
}
