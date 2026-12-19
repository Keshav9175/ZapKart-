import { useRef, useState, type ClipboardEvent, type HTMLAttributes, type KeyboardEvent } from 'react';
import { Star } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import { useField, useGroupLabel } from './Field';

/* -------------------------------------------------------------- OTP input */

export interface OTPInputProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  /** Number of boxes. Default 6. */
  length?: number;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Fires once every box is filled. */
  onComplete?: (value: string) => void;
  /** Digits only (default) or any character. */
  numeric?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}

/** One box per character. Typing advances, Backspace goes back, pasting fills every box. */
export function OTPInput({
  length = 6, value, defaultValue = '', onChange, onComplete, numeric = true, disabled, invalid, autoFocus, className, ...rest
}: OTPInputProps) {
  const [code, setCode] = useControllable(value, defaultValue, onChange);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const labelled = useGroupLabel(rest['aria-label'], rest['aria-labelledby']);
  const field = useField();
  const isInvalid = invalid ?? field?.invalid;
  const clean = (s: string) => (numeric ? s.replace(/\D/g, '') : s.replace(/\s/g, ''));

  const update = (next: string) => {
    const v = next.slice(0, length);
    setCode(v);
    if (v.length === length && !v.includes(' ')) onComplete?.(v);
  };
  const focusBox = (i: number) => boxes.current[Math.max(0, Math.min(length - 1, i))]?.focus();
  const setAt = (i: number, ch: string) => {
    const chars = code.padEnd(length, ' ').split('');
    chars[i] = ch || ' ';
    update(chars.join('').trimEnd());
  };

  const onKey = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (code[i] && code[i] !== ' ') setAt(i, '');
      else if (i > 0) {
        setAt(i - 1, '');
        focusBox(i - 1);
      }
    } else if (e.key === 'ArrowLeft') { e.preventDefault(); focusBox(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focusBox(i + 1); }
  };

  const onPaste = (i: number) => (e: ClipboardEvent<HTMLInputElement>) => {
    const text = clean(e.clipboardData.getData('text'));
    if (!text) return;
    e.preventDefault();
    const head = code.padEnd(length, ' ').slice(0, i);
    const next = (head + text).slice(0, length);
    update(next.trimEnd());
    focusBox(next.length);
  };

  return (
    <div role="group" className={cx('mn-otp', className)} {...rest} {...labelled}>
      {Array.from({ length }, (_, i) => {
        const ch = code[i] && code[i] !== ' ' ? code[i] : '';
        return (
          <input
            key={i}
            ref={(el) => {
              boxes.current[i] = el;
            }}
            id={i === 0 ? field?.id : undefined}
            inputMode={numeric ? 'numeric' : 'text'}
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            autoFocus={autoFocus && i === 0}
            aria-label={`Digit ${i + 1} of ${length}`}
            aria-invalid={isInvalid || undefined}
            aria-describedby={field?.describedBy}
            className={cx(isInvalid && 'is-invalid')}
            disabled={disabled ?? field?.disabled}
            value={ch}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const typed = clean(e.target.value);
              if (!typed) return;
              // Typing into a filled box: keep the new character only.
              if (typed.length === 2 && ch && typed.includes(ch)) {
                setAt(i, typed[0] === ch ? typed[1] : typed[0]);
                focusBox(i + 1);
                return;
              }
              if (typed.length > 1) {
                // Autofill or fast typing: spread from this box.
                const head = code.padEnd(length, ' ').slice(0, i);
                const next = (head + typed).slice(0, length);
                update(next.trimEnd());
                focusBox(next.length);
                return;
              }
              setAt(i, typed);
              focusBox(i + 1);
            }}
            onKeyDown={onKey(i)}
            onPaste={onPaste(i)}
          />
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------------- Rating */

export interface RatingProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** Number of stars. Default 5. */
  max?: number;
  /** Display only. */
  readOnly?: boolean;
}

/** Star rating for visit feedback. Arrow keys change the value; hover previews it. */
export function Rating({ value, defaultValue = 0, onChange, max = 5, readOnly, className, ...rest }: RatingProps) {
  const [current, setCurrent] = useControllable(value, defaultValue, onChange);
  const [hover, setHover] = useState(0);
  const labelled = useGroupLabel(rest['aria-label'], rest['aria-labelledby']);
  const shown = hover || current;

  if (readOnly) {
    return (
      <div role="img" aria-label={`${current} out of ${max} stars`} className={cx('mn-rating', className)} {...rest}>
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={cx('mn-rating-star', i < current && 'is-on')} aria-hidden>
            <Star />
          </span>
        ))}
      </div>
    );
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    let next = current;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(max, current + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(1, current - 1);
    else if (e.key === 'Home') next = 1;
    else if (e.key === 'End') next = max;
    else return;
    e.preventDefault();
    setCurrent(next);
    (e.currentTarget.children[next - 1] as HTMLElement | undefined)?.focus();
  };

  return (
    <div
      role="radiogroup"
      className={cx('mn-rating', className)}
      onKeyDown={onKey}
      onMouseLeave={() => setHover(0)}
      {...rest}
      {...labelled}
    >
      {Array.from({ length: max }, (_, i) => {
        const n = i + 1;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={current === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            tabIndex={current === n || (current === 0 && n === 1) ? 0 : -1}
            className={cx(n <= shown && 'is-on')}
            onMouseEnter={() => setHover(n)}
            onClick={() => setCurrent(n)}
          >
            <Star aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
