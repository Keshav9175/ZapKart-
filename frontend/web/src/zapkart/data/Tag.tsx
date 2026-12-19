import type { AnchorHTMLAttributes, ButtonHTMLAttributes, HTMLAttributes, MouseEvent, ReactNode } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import type { Hue, IconType } from '../core/types';

/* -------------------------------------------------------------------------- */
/* Tag                                                                        */
/* -------------------------------------------------------------------------- */

export interface TagProps extends HTMLAttributes<HTMLElement> {
  /** Swatch hue. Pick one per signal type and keep it stable across the product. Default slate. */
  hue?: Hue;
  /** No swatch: a quiet bordered label (e.g. "Sources ↗"). */
  plain?: boolean;
  /** Icon before the label. */
  icon?: IconType;
  /** Icon after the label (e.g. ArrowUpRight on a link). */
  iconEnd?: IconType;
  /** Render as a link. */
  href?: string;
  target?: string;
  rel?: string;
}

/**
 * Signal tag: a small colour swatch plus a short label that says why a row needs attention.
 * The hue only ever appears as the swatch; the label stays neutral ink.
 */
export function Tag({ hue = 'slate', plain, icon: Icon, iconEnd: IconEnd, href, className, children, ...rest }: TagProps) {
  const cls = cx('mn-tag', plain ? 'mn-tag--plain' : `mn-tag--${hue}`, className);
  const inner = (
    <>
      {Icon && <Icon aria-hidden />}
      <span>{children}</span>
      {IconEnd && <IconEnd aria-hidden />}
    </>
  );
  if (href) {
    return (
      <a href={href} className={cls} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {inner}
      </a>
    );
  }
  return (
    <span className={cls} {...rest}>
      {inner}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Chip                                                                       */
/* -------------------------------------------------------------------------- */

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  icon?: IconType;
  /** Filter name shown in secondary ink before the value: `field="Status"` → "Status: Denied". */
  field?: ReactNode;
  /** Trailing chevron for chips that open a menu. */
  caret?: boolean;
  size?: 'sm' | 'md';
  /** Active (applied) state. Blue, because an applied filter is a selection. */
  active?: boolean;
  defaultActive?: boolean;
  onActiveChange?: (active: boolean) => void;
  /** Clicking flips `active` (exposes aria-pressed). */
  toggle?: boolean;
  /** Shows a ✕ button; the chip becomes a non-button container. */
  onRemove?: () => void;
  removeLabel?: string;
}

/**
 * Filter chip. Three shapes: a menu trigger (`caret`), an on/off toggle (`toggle`),
 * and an applied filter you can clear (`onRemove`).
 */
export function Chip({
  icon: Icon, field, caret, size = 'md', active, defaultActive = false, onActiveChange, toggle, onRemove,
  removeLabel = 'Remove filter', className, children, onClick, type = 'button', ...rest
}: ChipProps) {
  const [on, setOn] = useControllable(active, defaultActive, onActiveChange);
  const cls = cx('mn-chip', size === 'sm' && 'mn-chip--sm', on && 'is-active', className);
  const content = (
    <>
      {Icon && <Icon aria-hidden />}
      {field != null && <span className="mn-chip-key">{field}:</span>}
      {field != null && children != null ? ' ' : null}
      {children}
      {caret && <ChevronDown aria-hidden />}
    </>
  );

  if (onRemove) {
    return (
      <span className={cls} id={rest.id} style={rest.style} title={rest.title}>
        {content}
        <button type="button" className="mn-chip-remove" aria-label={removeLabel} onClick={onRemove}>
          <X aria-hidden />
        </button>
      </span>
    );
  }

  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    if (toggle) setOn(!on);
    onClick?.(e);
  };
  return (
    <button type={type} className={cls} aria-pressed={toggle ? on : undefined} onClick={handle} {...rest}>
      {content}
    </button>
  );
}

/** A wrapping row of chips (filter bar). */
export function ChipGroup({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('u-row u-wrap', className)} role="group" {...rest}>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pills                                                                      */
/* -------------------------------------------------------------------------- */

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconType;
  active?: boolean;
  /** Render as a link instead of a button. */
  href?: string;
}

/** One quiet nav pill. Use inside <Pills>. */
export function Pill({ icon: Icon, active, href, className, children, type = 'button', ...rest }: PillProps) {
  const cls = cx('mn-pill', active && 'is-active', className);
  if (href) {
    return (
      <a href={href} className={cls} aria-current={active ? 'page' : undefined} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {Icon && <Icon aria-hidden />}
        {children}
      </a>
    );
  }
  return (
    <button type={type} className={cls} aria-pressed={active} {...rest}>
      {Icon && <Icon aria-hidden />}
      {children}
    </button>
  );
}

export interface PillItem {
  value: string;
  label: ReactNode;
  icon?: IconType;
  /** Optional count after the label. */
  count?: ReactNode;
}

export interface PillsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** Data-driven pills. Omit and pass <Pill> children for full control. */
  items?: PillItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}

/** Pill nav: low-emphasis view switcher (saved views, folders). One pill is active. */
export function Pills({ items, value, defaultValue, onChange, className, children, ...rest }: PillsProps) {
  const [current, setCurrent] = useControllable(value, defaultValue ?? items?.[0]?.value ?? '', onChange);
  return (
    <div className={cx('mn-pills', className)} role="group" {...rest}>
      {items
        ? items.map((it) => (
            <Pill key={it.value} icon={it.icon} active={current === it.value} onClick={() => setCurrent(it.value)}>
              {it.label}
              {it.count != null && <span className="mn-count">{it.count}</span>}
            </Pill>
          ))
        : children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Token                                                                      */
/* -------------------------------------------------------------------------- */

export interface TokenProps extends HTMLAttributes<HTMLSpanElement> {
  /** neutral (default) · primary for a selected value inside a multi-select. */
  tone?: 'neutral' | 'primary';
  onRemove?: () => void;
  removeLabel?: string;
}

/** A compact value token, as used inside tag inputs and multi-selects. */
export function Token({ tone = 'neutral', onRemove, removeLabel, className, children, ...rest }: TokenProps) {
  return (
    <span className={cx('mn-token', tone === 'primary' && 'mn-token--primary', className)} {...rest}>
      {children}
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel ?? (typeof children === 'string' ? `Remove ${children}` : 'Remove')}
          onClick={onRemove}
        >
          <X aria-hidden />
        </button>
      )}
    </span>
  );
}
