import {
  cloneElement, createContext, forwardRef, isValidElement, useContext, useEffect, useId, useRef,
  type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type KeyboardEventHandler,
  type MouseEvent, type MouseEventHandler, type ReactElement, type ReactNode,
} from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { cx, useClickOutside, useControllable, useEscape } from '../core/utils';
import type { IconType, Size } from '../core/types';
import { Button, type ButtonVariant } from '../primitives/Button';

const ITEM = '.mn-menu-item:not([disabled]):not([hidden])';

/* ---------------------------------------------------------------- Dropdown */

export interface DropdownContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Close and (by default) give focus back to the trigger. */
  close: (restoreFocus?: boolean) => void;
}

const DropdownContext = createContext<DropdownContextValue | null>(null);

/** The surrounding Dropdown's state, e.g. to close it from a button inside a popover. */
export function useDropdown(): DropdownContextValue | null {
  return useContext(DropdownContext);
}

interface TriggerProps {
  onClick?: MouseEventHandler<HTMLElement>;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
}

export interface DropdownProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** The element that opens the panel (a Button, a chip). It gets aria-expanded and the click handler. */
  trigger: ReactElement;
  /** The panel: a <Menu> or a `.mn-popover`. */
  children: ReactNode;
  /** Align the panel to the trigger's start (default) or end edge. */
  align?: 'start' | 'end';
  /** Open below (default) or above the trigger. */
  placement?: 'down' | 'up';
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Close when a menu item is chosen (default true). */
  closeOnSelect?: boolean;
  /** What the trigger opens, for aria-haspopup (default "menu"). */
  popup?: 'menu' | 'dialog' | 'listbox';
  /** Rendered before the trigger inside the same box (split buttons). */
  leading?: ReactNode;
}

/**
 * Trigger + panel. Closes on outside click, Escape (focus returns to the trigger) and item choice.
 * Arrow Down on the trigger, or opening it from the keyboard, focuses the first item.
 */
export function Dropdown({
  trigger, children, align = 'start', placement = 'down', open, defaultOpen = false, onOpenChange,
  closeOnSelect = true, popup = 'menu', leading, className, onClick, ...rest
}: DropdownProps) {
  const [isOpen, setOpen] = useControllable(open, defaultOpen, onOpenChange);
  const ref = useRef<HTMLDivElement>(null);
  const focusFirst = useRef(false);

  const triggerEl = () => ref.current?.querySelector<HTMLElement>(':scope > [data-mn-trigger]');
  const close = (restore = true) => {
    setOpen(false);
    if (restore) triggerEl()?.focus();
  };

  useClickOutside([ref], () => setOpen(false), isOpen);
  useEscape(() => close(true), isOpen);

  useEffect(() => {
    if (!isOpen || !focusFirst.current) return;
    focusFirst.current = false;
    const panel = ref.current?.querySelector<HTMLElement>(':scope > .mn-menu, :scope > .mn-popover');
    const first = panel?.querySelector<HTMLElement>(`${ITEM}, input, button, a[href], [tabindex]:not([tabindex="-1"])`);
    // Wait for the panel's visibility transition to start so it is focusable.
    const id = window.setTimeout(() => first?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  const tp = isValidElement(trigger) ? (trigger.props as TriggerProps) : {};
  const triggerNode = isValidElement(trigger)
    ? cloneElement(trigger as ReactElement<Record<string, unknown>>, {
        'data-mn-trigger': '',
        'aria-haspopup': popup,
        'aria-expanded': isOpen,
        onClick: (e: MouseEvent<HTMLElement>) => {
          tp.onClick?.(e);
          if (e.defaultPrevented) return;
          if (!isOpen && e.detail === 0) focusFirst.current = true; // opened with Enter / Space
          setOpen(!isOpen);
        },
        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
          tp.onKeyDown?.(e);
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            focusFirst.current = true;
            if (isOpen) {
              const first = ref.current?.querySelector<HTMLElement>(`:scope > .mn-menu ${ITEM}`);
              first?.focus();
              focusFirst.current = false;
            } else setOpen(true);
          }
        },
      })
    : trigger;

  return (
    <DropdownContext.Provider value={{ open: isOpen, setOpen, close }}>
      <div
        ref={ref}
        className={cx('mn-dropdown', align === 'end' && 'mn-dropdown--end', placement === 'up' && 'mn-dropdown--up', isOpen && 'is-open', className)}
        onClick={(e) => {
          onClick?.(e);
          const t = e.target as Element;
          if (closeOnSelect && t.closest('.mn-menu-item') && !t.closest('[data-keep-open]')) close(true);
        }}
        {...rest}
      >
        {leading}
        {triggerNode}
        {children}
      </div>
    </DropdownContext.Provider>
  );
}

/* -------------------------------------------------------------------- Menu */

export interface MenuProps extends HTMLAttributes<HTMLDivElement> {
  'aria-label'?: string;
}

/** A list of actions. Arrow keys, Home and End move between items; Enter runs one. */
export const Menu = forwardRef<HTMLDivElement, MenuProps>(function Menu({ className, onKeyDown, children, ...rest }, ref) {
  const handle = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(ITEM)];
    if (!items.length) return;
    const inInput = (e.target as Element).tagName === 'INPUT';
    const idx = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === 'ArrowDown') next = idx < 0 ? 0 : (idx + 1) % items.length;
    else if (e.key === 'ArrowUp') next = idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home' && !inInput) next = 0;
    else if (e.key === 'End' && !inInput) next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    items[next].focus();
  };
  return (
    <div ref={ref} role="menu" className={cx('mn-menu', className)} onKeyDown={handle} {...rest}>
      {children}
    </div>
  );
});

export interface MenuItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconType;
  /** Anything before the label instead of an icon (an avatar). */
  leading?: ReactNode;
  /** Keyboard hint on the right, e.g. "B" or "⌘K". */
  shortcut?: ReactNode;
  /** P3 text on the right (an MRN, a count). */
  description?: ReactNode;
  /** Destructive action, kept last after a separator. */
  danger?: boolean;
  /** Shows a check: the current choice in a select-style menu. */
  selected?: boolean;
  /** Keep the dropdown open after choosing this item. */
  keepOpen?: boolean;
}

export function MenuItem({
  icon: Icon, leading, shortcut, description, danger, selected, keepOpen, className, children, type = 'button', ...rest
}: MenuItemProps) {
  return (
    <button
      type={type}
      role={selected === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={selected === undefined ? undefined : selected}
      tabIndex={-1}
      data-keep-open={keepOpen ? '' : undefined}
      className={cx('mn-menu-item', danger && 'mn-menu-item--danger', selected && 'is-selected', className)}
      {...rest}
    >
      {Icon && <Icon aria-hidden />}
      {leading}
      {children}
      {description && <span className="mn-option-desc">{description}</span>}
      {shortcut && <span className="mn-kbd">{shortcut}</span>}
    </button>
  );
}

/** P4 heading for a run of items. */
export function MenuLabel({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-menu-label', className)} role="presentation" {...rest}>
      {children}
    </div>
  );
}

export function MenuSeparator({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('mn-menu-sep', className)} role="separator" {...rest} />;
}

/** Filter input at the top of a long menu. Filter the items yourself from `value`. */
export function MenuSearch({ className, placeholder = 'Search', 'aria-label': label, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cx('mn-menu-search', className)}>
      <div className="mn-input-group">
        <Search aria-hidden />
        <input className="mn-input" type="search" placeholder={placeholder} aria-label={label ?? placeholder} {...rest} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- MenuSelect */

export interface MenuSelectOption {
  value: string;
  label: ReactNode;
  icon?: IconType;
}

export interface MenuSelectProps {
  options: Array<string | MenuSelectOption>;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Builds the trigger from the current option, e.g. a chip that reads "Sort by Due date". */
  trigger: (selected: MenuSelectOption | undefined) => ReactElement;
  align?: 'start' | 'end';
  className?: string;
  'aria-label'?: string;
}

/** A single choice from a short list (sort order, filter value), shown as a menu with a check. */
export function MenuSelect({ options, value, defaultValue, onChange, trigger, align, className, 'aria-label': label }: MenuSelectProps) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const [current, setCurrent] = useControllable(value, defaultValue ?? opts[0]?.value ?? '', onChange);
  const selected = opts.find((o) => o.value === current);
  return (
    <Dropdown trigger={trigger(selected)} align={align} className={className}>
      <Menu aria-label={label}>
        {opts.map((o) => (
          <MenuItem key={o.value} icon={o.icon} selected={o.value === current} onClick={() => setCurrent(o.value)}>
            {o.label}
          </MenuItem>
        ))}
      </Menu>
    </Dropdown>
  );
}

/* ------------------------------------------------------------- SplitButton */

export interface SplitButtonProps {
  /** The main action's label. */
  children: ReactNode;
  icon?: IconType;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** The alternative actions: <MenuItem>s. */
  menu: ReactNode;
  /** Accessible name of the chevron (default "More options"). */
  menuLabel?: string;
  variant?: ButtonVariant;
  size?: Size;
  align?: 'start' | 'end';
  disabled?: boolean;
  className?: string;
}

/** One main action plus a menu of close alternatives (Send · Schedule send). */
export function SplitButton({
  children, icon, onClick, menu, menuLabel = 'More options', variant = 'primary', size = 'md', align = 'start', disabled, className,
}: SplitButtonProps) {
  return (
    <Dropdown
      role="group"
      className={cx('mn-btn-group', className)}
      align={align}
      leading={<Button variant={variant} size={size} icon={icon} onClick={onClick} disabled={disabled}>{children}</Button>}
      trigger={<Button variant={variant} size={size} iconOnly icon={ChevronDown} aria-label={menuLabel} disabled={disabled} />}
    >
      <Menu aria-label={menuLabel}>{menu}</Menu>
    </Dropdown>
  );
}

/* ----------------------------------------------------------------- Popover */

export interface PopoverProps extends Omit<DropdownProps, 'children' | 'title' | 'popup' | 'closeOnSelect'> {
  /** P1 line at the top of the panel. */
  title?: ReactNode;
  children?: ReactNode;
  /** Classes for the panel itself. */
  panelClassName?: string;
}

/** A small panel of detail or a quick edit, anchored to its trigger. Escape or an outside click closes it. */
export function Popover({ title, children, panelClassName, ...rest }: PopoverProps) {
  const titleId = useId();
  return (
    <Dropdown popup="dialog" closeOnSelect={false} {...rest}>
      <div className={cx('mn-popover', panelClassName)} role="dialog" aria-labelledby={title ? titleId : undefined}>
        {title && <p className="mn-popover-title" id={titleId}>{title}</p>}
        {children}
      </div>
    </Dropdown>
  );
}
