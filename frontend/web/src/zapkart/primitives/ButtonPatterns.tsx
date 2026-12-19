import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';
import { Dropdown } from '../navigation/Menu';
import { Button, type ButtonProps } from './Button';

/* ------------------------------------------------------------------ Copy */

export interface CopyButtonProps extends Omit<ButtonProps, 'onClick' | 'onCopy'> {
  /** Text written to the clipboard. */
  value: string;
  copiedLabel?: ReactNode;
  onCopy?: (value: string) => void;
}

/** Copies `value`, then shows a check and "Copied" for 1.4s. */
export function CopyButton({ value, copiedLabel = 'Copied', onCopy, children = 'Copy', iconOnly, ...rest }: CopyButtonProps) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 1400);
    return () => window.clearTimeout(t);
  }, [done]);
  return (
    <Button
      {...rest}
      iconOnly={iconOnly}
      icon={done ? Check : Copy}
      aria-label={iconOnly ? (done ? String(copiedLabel) : 'Copy') : undefined}
      onClick={async () => {
        await navigator.clipboard?.writeText(value);
        setDone(true);
        onCopy?.(value);
      }}
    >
      {iconOnly ? null : done ? copiedLabel : children}
    </Button>
  );
}

/* ---------------------------------------------------------------- Toggle */

export interface ToggleButtonProps extends Omit<ButtonProps, 'onChange'> {
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
}

/** A button that stays on (aria-pressed): bold, pin, follow, mute. */
export function ToggleButton({ pressed, defaultPressed = false, onPressedChange, className, onClick, ...rest }: ToggleButtonProps) {
  const [on, setOn] = useControllable(pressed, defaultPressed, onPressedChange);
  return (
    <Button
      {...rest}
      aria-pressed={on}
      className={cx('mn-toggle-btn', on && 'is-on', className)}
      onClick={(e) => {
        setOn(!on);
        onClick?.(e);
      }}
    />
  );
}

/* ---------------------------------------------------------- Hold to confirm */

export interface HoldButtonProps extends Omit<ButtonProps, 'onClick'> {
  /** Runs once the button has been held for `duration`. */
  onConfirm: () => void;
  /** Milliseconds to hold. Default 1200. */
  duration?: number;
  /** Label while holding. */
  holdingLabel?: ReactNode;
}

/** Destructive action that needs a press-and-hold (pointer, Space or Enter). */
export function HoldButton({ onConfirm, duration = 1200, holdingLabel = 'Keep holding…', children, className, style, ...rest }: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const start = () => {
    if (holding) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      onConfirm();
    }, duration);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <Button
      variant="danger"
      {...rest}
      className={cx('mn-hold-btn', holding && 'is-holding', className)}
      style={{ ...style, ['--_hold' as string]: `${duration}ms` }}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && stop()}
      aria-description={`Press and hold for ${Math.round(duration / 100) / 10} seconds`}
    >
      <span className="mn-hold-fill" aria-hidden />
      <span className="mn-hold-label">{holding ? holdingLabel : children}</span>
    </Button>
  );
}

/* --------------------------------------------------------------- Progress */

export interface ProgressButtonProps extends ButtonProps {
  /** 0–100 shows a fill and disables the button; null/undefined is idle. */
  progress?: number | null;
}

/** Button that fills while its task runs (upload, export, sync). */
export function ProgressButton({ progress, className, style, disabled, children, ...rest }: ProgressButtonProps) {
  const busy = progress != null && progress < 100;
  return (
    <Button
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx('mn-progress-btn', busy && 'is-busy', className)}
      style={{ ...style, ['--_p' as string]: `${Math.max(0, Math.min(100, progress ?? 0))}%` }}
    >
      {busy && <span className="mn-progress-btn-fill" aria-hidden />}
      <span className="mn-hold-label">{children}</span>
    </Button>
  );
}

/* -------------------------------------------------------------------- FAB */

export interface FabProps extends Omit<ButtonProps, 'icon' | 'iconOnly' | 'children'> {
  icon: IconType;
  /** Accessible name; shown as text when `extended`. */
  label: string;
  extended?: boolean;
  /** Pin to the viewport corner. Leave off to place it yourself. */
  fixed?: boolean;
}

/** Floating action button for the one primary action on mobile screens. */
export function Fab({ icon, label, extended, fixed, className, variant = 'primary', size = 'lg', ...rest }: FabProps) {
  return (
    <Button
      {...rest}
      variant={variant}
      size={size}
      icon={icon}
      iconOnly={!extended}
      pill
      aria-label={extended ? undefined : label}
      className={cx('mn-fab', fixed && 'mn-fab--fixed', className)}
    >
      {extended ? label : null}
    </Button>
  );
}

/* --------------------------------------------------------- Dropdown button */

export interface DropdownButtonProps extends Omit<ButtonProps, 'children'> {
  label: ReactNode;
  /** Menu content: <Menu><MenuItem/>…</Menu>. */
  children: ReactNode;
  align?: 'start' | 'end';
}

/** Button that opens a menu, with a trailing chevron. */
export function DropdownButton({ label, children, align = 'start', ...rest }: DropdownButtonProps) {
  return (
    <Dropdown align={align} trigger={<Button {...rest} iconEnd={ChevronDown}>{label}</Button>}>
      {children}
    </Dropdown>
  );
}
