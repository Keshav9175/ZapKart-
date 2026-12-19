import { useId, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { ArrowLeft, ChevronRight, Ellipsis, LogOut, Pencil, Star, Trash2 } from 'lucide-react';
import { cx } from '../core/utils';
import { Badge } from '../data/Badge';
import { Dropdown, Menu, MenuItem, MenuSeparator } from '../navigation/Menu';
import { NavItem } from '../navigation/SideNav';
import { Button } from '../primitives/Button';
import { Text } from '../primitives/Text';
import type { AccountLink } from './Account';
import { showPhone } from './contact';
import { placeIcon, placeKind } from './Location';
import type { DeliveryLocation } from './types';

/* ---------------------------------------------------------- AccountLayout */

export interface AccountLayoutProps extends HTMLAttributes<HTMLDivElement> {
  links: AccountLink[];
  /** Router link that marks itself active, e.g. `NavLink`. */
  linkAs: ElementType;
  onLogOut: () => void;
}

/** Account pages on wide screens: menu on the left, page on the right. Phones only show the page. */
export function AccountLayout({ links, linkAs, onLogOut, className, children, ...rest }: AccountLayoutProps) {
  return (
    <div className={cx('mn-container mn-account-layout', className)} {...rest}>
      <nav className="mn-account-nav" aria-label="Account">
        {links.map((l) => <NavItem key={l.to} as={linkAs} to={l.to} icon={l.icon} badge={l.badge && <Badge tone="primary">{l.badge}</Badge>}>{l.label}</NavItem>)}
        <MenuSeparator />
        <NavItem icon={LogOut} onClick={onLogOut}>Log out</NavItem>
      </nav>
      <div className="mn-account-content">{children}</div>
    </div>
  );
}

export interface AccountPageProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: ReactNode;
  /** Button on the right of the title. */
  action?: ReactNode;
  linkAs: ElementType;
  /** Where the back button goes. Leave out on the first page. Only phones show it, unless `deep`. */
  backTo?: string;
  backLabel?: string;
  /** A page inside a page, such as one order: wide screens need the way back too. */
  deep?: boolean;
}

/** Title row and content of one account page. The title sits in the same place on every page. */
export function AccountPage({ title, action, linkAs: LinkTag, backTo, backLabel = 'Back to account', deep, className, children, ...rest }: AccountPageProps) {
  const id = useId();
  return (
    <section className={cx('mn-account-page', className)} aria-labelledby={id} {...rest}>
      <div className="mn-account-title">
        {backTo && <LinkTag to={backTo} className={cx('mn-account-back', deep && 'is-deep')} aria-label={backLabel}><ArrowLeft aria-hidden /></LinkTag>}
        <Text as="h1" variant="page-title" id={id}>{title}</Text>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The account menu as a page, for phones. */
export function AccountLinkList({ links, linkAs: LinkTag, onLogOut }: Pick<AccountLayoutProps, 'links' | 'linkAs' | 'onLogOut'>) {
  return (
    <ul className="mn-rows mn-account-links">
      {links.map((l) => (
        <li key={l.to}>
          <LinkTag to={l.to}><l.icon aria-hidden /><span>{l.label}</span>{l.badge && <Badge tone="primary">{l.badge}</Badge>}<ChevronRight aria-hidden /></LinkTag>
        </li>
      ))}
      <li><button type="button" onClick={onLogOut}><LogOut aria-hidden /><span>Log out</span></button></li>
    </ul>
  );
}

/* ------------------------------------------------------------- SettingRow */

export interface SettingRowProps extends HTMLAttributes<HTMLDivElement> {
  label: ReactNode;
  value?: ReactNode;
  /** Edit button or switch on the right. */
  action?: ReactNode;
}

/** One detail of the account with a way to change it. Put several inside `.mn-rows`. */
export function SettingRow({ label, value, action, className, ...rest }: SettingRowProps) {
  return (
    <div className={cx('mn-setting', className)} {...rest}>
      <div>
        {label && <span className="mn-setting-label">{label}</span>}
        {value && <span className="mn-setting-value">{value}</span>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------- AddressRow */

export interface AddressRowProps {
  address: DeliveryLocation;
  isDefault?: boolean;
  /** We are delivering here now. */
  current?: boolean;
  /** No store delivers here. It can't be the default. */
  notServed?: boolean;
  onEdit: () => void;
  onDefault: () => void;
  onDelete: () => void;
}

/** A saved address with its label, receiver and a menu to change it. */
export function AddressRow({ address, isDefault, current, notServed, onEdit, onDefault, onDelete }: AddressRowProps) {
  const Icon = placeIcon(address);
  const kind = placeKind(address);
  return (
    <li className="mn-address-row">
      <Icon aria-hidden className="mn-place-icon" />
      <div className="mn-place-text">
        <span className="mn-place-name">
          <span className="u-break">{address.label}</span>
          {kind !== address.label && <Badge>{kind}</Badge>}
          {isDefault && <Badge tone="success">Default</Badge>}
          {current && <Badge tone="primary">Delivering here</Badge>}
          {notServed && <Badge tone="warning">Not in our area yet</Badge>}
        </span>
        <span className="mn-place-line" title={`${address.line}, ${address.pincode}`}>{address.line}, {address.pincode}</span>
        {address.receiver && <span className="mn-place-line">{address.receiver}{address.phone && `, ${showPhone(address.phone)}`}</span>}
      </div>
      <Dropdown align="end" trigger={<Button variant="ghost" iconOnly icon={Ellipsis} aria-label={`Change ${address.label}`} />}>
        <Menu aria-label={`Change ${address.label}`}>
          <MenuItem icon={Pencil} onClick={onEdit}>Edit</MenuItem>
          {!isDefault && !notServed && <MenuItem icon={Star} onClick={onDefault}>Set as default</MenuItem>}
          <MenuSeparator />
          <MenuItem icon={Trash2} danger onClick={onDelete}>Delete</MenuItem>
        </Menu>
      </Dropdown>
    </li>
  );
}
