import type { ButtonHTMLAttributes, ElementType, HTMLAttributes, ReactNode } from 'react';
import { ChevronDown, MapPin, ShoppingCart } from 'lucide-react';
import { cx } from '../core/utils';
import { Count } from '../data/Indicators';
import { Tooltip } from '../navigation/Tooltip';
import { Button } from '../primitives/Button';
import { Logo } from '../primitives/Logo';
import { plural, rupees } from './format';
import { DeliveryTime } from './Product';
import type { Category } from './types';

/* --------------------------------------------------------- LocationButton */

export interface LocationButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** "Home", "Work" or a pincode. */
  label: string;
  /** Full address, shown on wider screens. */
  address: string;
  etaMinutes: number;
  /** Set when the store is closed: "Opens 6 am". */
  closedNote?: string;
}

/** Shows how fast and where we deliver. Opens the location picker. */
export function LocationButton({ label, address, etaMinutes, closedNote, className, ...rest }: LocationButtonProps) {
  return (
    <button type="button" className={cx('mn-location', className)} {...rest}>
      {closedNote ? <span className="mn-eta is-closed">{closedNote}</span> : <DeliveryTime minutes={etaMinutes} prefix="Delivery in" />}
      <span className="mn-location-line">
        <MapPin aria-hidden />
        <span className="u-truncate"><strong>{label}</strong><span className="mn-location-address"> {address}</span></span>
        <ChevronDown aria-hidden />
      </span>
      <span className="u-sr">Change delivery location</span>
    </button>
  );
}

/* ------------------------------------------------------------- CartButton */

export interface CartButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  count: number;
  total: number;
}

/** Cart icon with the number of items on it. The amount shows on hover and is read out. */
export function CartButton({ count, total, className, ...rest }: CartButtonProps) {
  return (
    <Tooltip label={count ? `Cart, ${rupees(total)}` : 'Cart'} position="bottom">
      <Button
        size="lg"
        variant="ghost"
        iconOnly
        className={cx('mn-header-icon', className)}
        aria-label={count ? `Open cart, ${plural(count, 'item')}, ${rupees(total)}` : 'Open cart, empty'}
        data-cart-target
        {...rest}
      >
        <ShoppingCart aria-hidden />
        {count > 0 && <Count key={count} tone="primary" className="mn-header-icon-count">{count}</Count>}
      </Button>
    </Tooltip>
  );
}

/* ------------------------------------------------------------ CategoryNav */

export interface CategoryNavProps extends HTMLAttributes<HTMLElement> {
  categories: Category[];
  /** Router link that marks itself active, e.g. `NavLink`. */
  linkAs: ElementType;
  hrefFor: (category: Category) => string;
}

/** All categories in one line under the header. Desktop and tablet only. */
export function CategoryNav({ categories, linkAs: LinkTag, hrefFor, className, ...rest }: CategoryNavProps) {
  return (
    <nav className={cx('mn-catnav', className)} aria-label="Categories" {...rest}>
      <ul className="mn-container">
        {categories.map((c) => (
          <li key={c.id}><LinkTag to={hrefFor(c)} className="mn-catnav-link"><c.icon aria-hidden />{c.shortName}</LinkTag></li>
        ))}
      </ul>
    </nav>
  );
}

/* ------------------------------------------------------------ StoreHeader */

export interface StoreHeaderProps extends HTMLAttributes<HTMLElement> {
  linkAs: ElementType;
  location: ReactNode;
  search: ReactNode;
  cart: ReactNode;
  /** AccountButton, before the cart. */
  account?: ReactNode;
  /** CategoryNav. */
  nav?: ReactNode;
}

/** Sticky header: logo, delivery location, search, account and cart. Search drops to its own line on phones. */
export function StoreHeader({ linkAs: LinkTag, location, search, cart, account, nav, className, ...rest }: StoreHeaderProps) {
  return (
    <header className={cx('mn-store-header', className)} {...rest}>
      <div className="mn-container mn-store-header-row">
        <LinkTag to="/" className="mn-store-header-logo" aria-label="ZapKart home"><Logo alt="" size="md" /></LinkTag>
        {location}
        <div className="mn-store-header-search">{search}</div>
        <div className="mn-store-header-actions">{account}{cart}</div>
      </div>
      {nav}
    </header>
  );
}
