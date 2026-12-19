import { useRef, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx, useControllable } from '../core/utils';
import type { Hue, IconType } from '../core/types';
import { useGroupLabel } from './Field';

/** Arrow-key movement between the enabled buttons of a single-choice group. */
function useArrowKeys(onPick: (index: number) => void, count: number, isDisabled: (i: number) => boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>(':scope > button') ?? [])];
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (from < 0) return;
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'End' ? -1 : 1;
    let i = e.key === 'Home' ? -1 : e.key === 'End' ? count : from;
    for (let k = 0; k < count; k++) {
      i = (i + dir + count) % count;
      if (!isDisabled(i)) break;
    }
    buttons[i]?.focus();
    onPick(i);
  };
  return { ref, onKeyDown };
}

/* ------------------------------------------------------ Segmented control */

export interface SegmentedOption {
  value: string;
  /** Always required: visible text, or the accessible name when `iconOnly`. */
  label: string;
  icon?: IconType;
  disabled?: boolean;
}

export interface SegmentedControlProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  options: SegmentedOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** seg (default): joined track for view switches · pills: loose pill nav for filters. */
  variant?: 'seg' | 'pills';
  /** Show icons only; labels become aria-labels. */
  iconOnly?: boolean;
}

/** Switch between 2–5 views of the same content. Arrow keys move the selection. */
export function SegmentedControl({
  options, value, defaultValue, onChange, variant = 'seg', iconOnly, className, ...rest
}: SegmentedControlProps) {
  const [current, setCurrent] = useControllable(value, defaultValue ?? options[0]?.value ?? '', onChange);
  const keys = useArrowKeys((i) => setCurrent(options[i].value), options.length, (i) => Boolean(options[i].disabled));
  const labelled = useGroupLabel(rest['aria-label'], rest['aria-labelledby']);
  return (
    <div
      ref={keys.ref}
      role="radiogroup"
      className={cx(variant === 'pills' ? 'mn-pills' : 'mn-seg', className)}
      onKeyDown={keys.onKeyDown}
      {...rest}
      {...labelled}
    >
      {options.map((o) => {
        const on = o.value === current;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={iconOnly ? o.label : undefined}
            tabIndex={on ? 0 : -1}
            disabled={o.disabled}
            className={cx(variant === 'pills' && 'mn-pill', on && 'is-active')}
            onClick={() => setCurrent(o.value)}
          >
            {Icon && <Icon aria-hidden />}
            {!iconOnly && o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------ Time slots */

export interface TimeSlot {
  value: string;
  label?: ReactNode;
  /** Booked or outside hours: struck through and not selectable. */
  disabled?: boolean;
}

export interface TimeSlotsProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** "8:00 AM" strings or slot objects. */
  slots: Array<string | TimeSlot>;
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
}

/** A grid of bookable times. Taken slots stay visible but disabled. */
export function TimeSlots({ slots, value, defaultValue = null, onChange, className, ...rest }: TimeSlotsProps) {
  const list: TimeSlot[] = slots.map((s) => (typeof s === 'string' ? { value: s } : s));
  const [current, setCurrent] = useControllable<string | null>(value, defaultValue, onChange as ((v: string | null) => void) | undefined);
  const keys = useArrowKeys((i) => setCurrent(list[i].value), list.length, (i) => Boolean(list[i].disabled));
  const labelled = useGroupLabel(rest['aria-label'], rest['aria-labelledby']);
  const firstEnabled = list.findIndex((s) => !s.disabled);
  const hasCurrent = list.some((s) => s.value === current && !s.disabled);
  return (
    <div ref={keys.ref} role="radiogroup" className={cx('mn-time-slots', className)} onKeyDown={keys.onKeyDown} {...rest} {...labelled}>
      {list.map((s, i) => {
        const on = s.value === current;
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!hasCurrent && i === firstEnabled) ? 0 : -1}
            disabled={s.disabled}
            className={cx(on && 'is-active')}
            onClick={() => setCurrent(s.value)}
          >
            {s.label ?? s.value}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- Swatches */

export interface Swatch {
  value: string;
  /** Accessible name, e.g. "Blue". */
  label: string;
  /** A tag hue (uses --tag-*) … */
  hue?: Hue;
  /** … or any CSS colour. */
  color?: string;
}

export const DEFAULT_SWATCHES: Swatch[] = [
  { value: 'blue', label: 'Blue', hue: 'blue' },
  { value: 'violet', label: 'Violet', hue: 'violet' },
  { value: 'lime', label: 'Lime', hue: 'lime' },
  { value: 'amber', label: 'Amber', hue: 'amber' },
  { value: 'salmon', label: 'Salmon', hue: 'salmon' },
  { value: 'cyan', label: 'Cyan', hue: 'cyan' },
  { value: 'ink', label: 'Ink', hue: 'ink' },
];

export interface SwatchesProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** Defaults to seven tag hues. */
  options?: Swatch[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}

/** Colour picker for tags and signals. Tag hues only appear as small swatches like these. */
export function Swatches({ options = DEFAULT_SWATCHES, value, defaultValue, onChange, className, ...rest }: SwatchesProps) {
  const [current, setCurrent] = useControllable(value, defaultValue ?? options[0]?.value ?? '', onChange);
  const keys = useArrowKeys((i) => setCurrent(options[i].value), options.length, () => false);
  const labelled = useGroupLabel(rest['aria-label'], rest['aria-labelledby']);
  return (
    <div ref={keys.ref} role="radiogroup" className={cx('mn-swatches', className)} onKeyDown={keys.onKeyDown} {...rest} {...labelled}>
      {options.map((s) => {
        const on = s.value === current;
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={s.label}
            title={s.label}
            tabIndex={on ? 0 : -1}
            className={cx(on && 'is-active')}
            style={{ '--_c': s.color ?? `var(--tag-${s.hue ?? s.value})` } as CSSProperties}
            onClick={() => setCurrent(s.value)}
          />
        );
      })}
    </div>
  );
}
