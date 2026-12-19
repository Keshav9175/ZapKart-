import { cloneElement, isValidElement, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { cx } from '../core/utils';

export interface TooltipProps {
  /** Short plain text (CSS tooltip, so no markup). */
  label: string;
  /** top (default) · bottom (in top bars) · right (in the rail) · left. */
  position?: 'top' | 'bottom' | 'right' | 'left';
  /** One element that can take focus. Icon-only buttons still need their own aria-label. */
  children: ReactElement;
}

/**
 * Names an icon button or explains a number on hover and keyboard focus.
 * Never put essential information or actions in a tooltip: touch users can't see it.
 */
export function Tooltip({ label, position = 'top', children }: TooltipProps) {
  if (!isValidElement(children)) return children;
  return cloneElement(children as ReactElement<Record<string, unknown>>, {
    'data-tooltip': label,
    'data-tooltip-pos': position === 'top' ? undefined : position,
  });
}

/** Tooltip bubble drawn in place (onboarding hints, docs). */
export function StaticTooltip({ className, children, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cx('mn-tooltip-static', className)} {...rest}>
      {children}
    </span>
  );
}

export interface ShortcutItem {
  /** What the shortcut does. */
  label: ReactNode;
  /** Keys pressed together, e.g. ["Ctrl", "K"]. */
  keys: string[];
}

export interface ShortcutsProps extends HTMLAttributes<HTMLDListElement> {
  items: ShortcutItem[];
}

/** Keyboard shortcut reference (help popover, shortcuts modal). */
export function Shortcuts({ items, className, ...rest }: ShortcutsProps) {
  return (
    <dl className={cx('mn-shortcuts', className)} {...rest}>
      {items.map((it, i) => (
        <div key={i}>
          <dt>{it.label}</dt>
          <dd>
            {it.keys.map((k) => (
              <kbd key={k} className="mn-kbd">{k}</kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
