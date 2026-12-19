import { useEffect, useState, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import { useFieldControl, useFieldCounter } from './Field';

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/* --------------------------------------------------------- Number stepper */

export interface NumberStepperProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step' | 'size' | 'type'> {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Names the decrease / increase buttons, e.g. "refills". */
  unitLabel?: string;
}

/** Small whole-number counts: refills, quantity, days supply. Arrow keys step, typing is clamped on blur. */
export function NumberStepper({
  value, defaultValue = 0, onChange, min = 0, max = Number.MAX_SAFE_INTEGER, step = 1, unitLabel, className, disabled, ...rest
}: NumberStepperProps) {
  const [current, setCurrent] = useControllable(value, defaultValue, onChange);
  const [draft, setDraft] = useState(String(current));
  useEffect(() => setDraft(String(current)), [current]);
  const { invalid, ...wired } = useFieldControl({ ...rest, disabled });

  const commit = (n: number) => {
    const next = clamp(Number.isFinite(n) ? n : current, min, max);
    setDraft(String(next));
    if (next !== current) setCurrent(next);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); commit(current + step); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); commit(current - step); }
    else if (e.key === 'Home') { e.preventDefault(); commit(min); }
    else if (e.key === 'End' && max !== Number.MAX_SAFE_INTEGER) { e.preventDefault(); commit(max); }
    else if (e.key === 'Enter') commit(parseFloat(draft));
  };
  const unit = unitLabel ? ` ${unitLabel}` : '';

  return (
    <div className={cx('mn-stepper-input', invalid && 'is-invalid', wired.disabled && 'is-disabled', className)}>
      <button type="button" aria-label={`Decrease${unit}`} disabled={wired.disabled || current <= min} onClick={() => commit(current - step)} tabIndex={-1}>
        <Minus aria-hidden />
      </button>
      <input
        {...rest}
        {...wired}
        role="spinbutton"
        inputMode="numeric"
        aria-valuenow={current}
        aria-valuemin={min}
        aria-valuemax={max === Number.MAX_SAFE_INTEGER ? undefined : max}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d.-]/g, ''))}
        onBlur={(e) => {
          commit(parseFloat(draft));
          rest.onBlur?.(e);
        }}
        onKeyDown={onKey}
      />
      <button type="button" aria-label={`Increase${unit}`} disabled={wired.disabled || current >= max} onClick={() => commit(current + step)} tabIndex={-1}>
        <Plus aria-hidden />
      </button>
    </div>
  );
}

/* ----------------------------------------------------------------- Slider */

export interface SliderProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step' | 'size' | 'type'> {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Appended to the shown value, e.g. "h" or " mg". */
  unit?: string;
  /** Show the current value (in the Field label, or next to the slider when standalone). Default true. */
  showValue?: boolean;
  /** Custom value text, e.g. (v) => `${v} hours before`. */
  format?: (value: number) => string;
}

/** Range input with a filled track. Inside a Field the value shows in the label. */
export function Slider({
  value, defaultValue, onChange, min = 0, max = 100, step = 1, unit = '', showValue = true, format, className, style, ...rest
}: SliderProps) {
  const [current, setCurrent] = useControllable(value, defaultValue ?? Math.round((min + max) / 2), onChange);
  const { invalid: _invalid, ...wired } = useFieldControl(rest);
  const text = format ? format(current) : `${current}${unit}`;
  const inField = useFieldCounter(showValue ? text : undefined);
  const pct = max === min ? 0 : ((current - min) / (max - min)) * 100;

  const input = (
    <input
      {...rest}
      {...wired}
      type="range"
      className={cx('mn-slider', className)}
      min={min}
      max={max}
      step={step}
      value={current}
      aria-valuetext={text}
      style={{ ...style, '--v': `${pct}%` } as CSSProperties}
      onChange={(e) => setCurrent(Number(e.target.value))}
    />
  );
  if (inField || !showValue) return input;
  return (
    <div className="u-row mn-slider-row">
      {input}
      <span className="mn-counter">{text}</span>
    </div>
  );
}
