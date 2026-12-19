import type { HTMLAttributes, ReactNode } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';
import { Avatar } from '../primitives/Avatar';
import { Dropdown, Menu, MenuItem, MenuSeparator } from './Menu';

/* ---------------------------------------------------------------- Bottom nav */

export interface BottomNavItem {
  value: string;
  label: string;
  icon: IconType;
  /** Small count on the icon. */
  badge?: number;
}

export interface BottomNavProps extends Omit<HTMLAttributes<HTMLElement>, 'onChange'> {
  items: BottomNavItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** bar: full-width with hairline · floating: rounded pill above content. */
  variant?: 'bar' | 'floating';
  /** Pin to the bottom of the viewport. */
  fixed?: boolean;
}

/** Mobile tab bar: 3–5 destinations, icon over label. */
export function BottomNav({ items, value, defaultValue, onChange, variant = 'bar', fixed, className, ...rest }: BottomNavProps) {
  const [cur, setCur] = useControllable(value, defaultValue ?? items[0]?.value ?? '', onChange);
  return (
    <nav className={cx('mn-bottomnav', `mn-bottomnav--${variant}`, fixed && 'is-fixed', className)} aria-label="Primary" {...rest}>
      {items.map(({ value: v, label, icon: Icon, badge }) => (
        <button key={v} type="button" className={cx('mn-bottomnav-item', cur === v && 'is-active')} aria-current={cur === v ? 'page' : undefined} onClick={() => setCur(v)}>
          <span className="mn-bottomnav-icon">
            <Icon aria-hidden />
            {badge ? <span className="mn-bottomnav-badge">{badge > 99 ? '99+' : badge}</span> : null}
          </span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ Switcher */

export interface SwitcherItem {
  id: string;
  name: string;
  /** Second line: plan, role, member count. */
  meta?: ReactNode;
}

export interface SwitcherProps {
  items: SwitcherItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  /** org (initials tile), team (icon tile) or person (portrait). */
  kind?: 'org' | 'team' | 'person';
  /** Label for the create row; omit to hide it. */
  createLabel?: string;
  onCreate?: () => void;
  /** Section label in the menu. */
  heading?: string;
  className?: string;
}

/** Workspace / organisation / account / project switcher for the top of a sidebar. */
export function Switcher({ items, value, defaultValue, onChange, kind = 'org', createLabel, onCreate, heading, className }: SwitcherProps) {
  const [cur, setCur] = useControllable(value, defaultValue ?? items[0]?.id ?? '', onChange);
  const sel = items.find((i) => i.id === cur) ?? items[0];
  const av = (name: string, size: 'sm' | 'md') => (kind === 'person' ? <Avatar name={name} size={size} /> : <Avatar name={name} kind={kind} size={size} />);
  return (
    <Dropdown
      className={className}
      trigger={
        <button type="button" className="mn-switcher">
          {sel && av(sel.name, 'md')}
          <span className="mn-switcher-text">
            <strong>{sel?.name}</strong>
            {sel?.meta && <span>{sel.meta}</span>}
          </span>
          <ChevronsUpDown aria-hidden className="mn-switcher-caret" />
        </button>
      }
    >
      <Menu aria-label={heading ?? 'Switch'}>
        {heading && <div className="mn-menu-label">{heading}</div>}
        {items.map((i) => (
          <MenuItem key={i.id} leading={av(i.name, 'sm')} description={i.meta} selected={i.id === cur} onClick={() => setCur(i.id)}>
            {i.name}
            {i.id === cur && <Check aria-hidden className="mn-switcher-check" />}
          </MenuItem>
        ))}
        {createLabel && (
          <>
            <MenuSeparator />
            <MenuItem icon={Plus} onClick={onCreate}>{createLabel}</MenuItem>
          </>
        )}
      </Menu>
    </Dropdown>
  );
}
