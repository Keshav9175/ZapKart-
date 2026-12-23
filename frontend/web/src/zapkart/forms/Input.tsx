import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff, Search } from 'lucide-react';
import { hotkeyText } from '../core/hotkey';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { useFieldControl } from './Field';

export type InputSize = 'sm' | 'md' | 'lg';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** sm 28 · md 32 (default) · lg 40. */
  size?: InputSize;
  /** Leading icon inside the field. */
  icon?: IconType;
  /** Trailing slot inside the field: a <Kbd>, a ghost icon button, a unit. */
  end?: ReactNode;
  /** Red border + aria-invalid. Set automatically inside <Field error>. */
  invalid?: boolean;
  /** Green border for a verified value. */
  valid?: boolean;
  /** Class for the wrapper when `icon` or `end` is set. */
  wrapperClassName?: string;
}

/** Single-line text input. Add `icon` / `end` for search boxes and inline actions. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { size = 'md', icon: Icon, end, invalid, valid, className, wrapperClassName, ...rest },
  ref,
) {
  const { invalid: isInvalid, ...wired } = useFieldControl(rest, invalid);
  const input = (
    <input
      ref={ref}
      {...rest}
      {...wired}
      className={cx('mn-input', size !== 'md' && `mn-input--${size}`, isInvalid && 'is-invalid', valid && 'is-valid', className)}
    />
  );
  if (!Icon && end === undefined) return input;
  return (
    <div className={cx('mn-input-group', wrapperClassName)}>
      {Icon && <Icon aria-hidden />}
      {input}
      {end !== undefined && <span className="mn-input-end">{end}</span>}
    </div>
  );
});

export interface InputGroupProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** Addon before the input: "$", a country code, an icon + text. */
  before?: ReactNode;
  /** Addon after the input: a unit such as "USD" or "mg". */
  after?: ReactNode;
  invalid?: boolean;
  /** Class for the outer .mn-affix box. */
  wrapperClassName?: string;
}

/** Input with joined addons for units, currency and prefixes. */
export const InputGroup = forwardRef<HTMLInputElement, InputGroupProps>(function InputGroup(
  { before, after, invalid, className, wrapperClassName, ...rest },
  ref,
) {
  const { invalid: isInvalid, ...wired } = useFieldControl(rest, invalid);
  return (
    <div className={cx('mn-affix', isInvalid && 'is-invalid', wrapperClassName)}>
      {before !== undefined && <span className="mn-affix-addon">{before}</span>}
      <input ref={ref} {...rest} {...wired} className={cx('mn-input', className)} />
      {after !== undefined && <span className="mn-affix-addon">{after}</span>}
    </div>
  );
});

export interface SearchInputProps extends Omit<InputProps, 'icon' | 'type'> {
  /** Focus this input on Ctrl/⌘ K and show the key hint. */
  hotkey?: boolean;
}

/** Search box with a leading magnifier. `hotkey` binds Ctrl/⌘ K. */
export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { hotkey, end, ...rest },
  ref,
) {
  const inner = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLInputElement);
  useEffect(() => {
    if (!hotkey) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inner.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hotkey]);
  return (
    <Input
      ref={inner}
      type="search"
      icon={Search}
      end={end ?? (hotkey ? <span className="mn-kbd">{hotkeyText('K')}</span> : undefined)}
      {...rest}
    />
  );
});

export type PasswordInputProps = Omit<InputProps, 'type' | 'end'>;

/** Password field with a show/hide toggle. */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput({ className, ...props }, ref) {
  const [shown, setShown] = useState(false);
  return (
    <Input
      ref={ref}
      type={shown ? 'text' : 'password'}
      autoComplete="current-password"
      {...props}
      className={cx(!shown && 'mn-input--dots', className)}
      end={
        <button
          type="button"
          className="mn-btn mn-btn--ghost mn-btn--icon mn-btn--xs"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
        >
          {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </button>
      }
    />
  );
});
