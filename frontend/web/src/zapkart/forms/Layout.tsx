import { useEffect, useId, useRef, type FieldsetHTMLAttributes, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { cx, useControllable } from '../core/utils';
import type { IconType } from '../core/types';

/* ------------------------------------------------------------- InlineEdit */

export interface InlineEditProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'onChange' | 'defaultValue' | 'children'> {
  value?: string;
  defaultValue?: string;
  /** Fires on commit (blur or Enter), not on every keystroke. */
  onChange?: (value: string) => void;
  /** Accessible name, e.g. "Signal name". */
  'aria-label': string;
  /** Shown when the value is empty. */
  placeholder?: string;
}

/**
 * Text that becomes editable in place (titles, list names). Enter commits, Escape reverts.
 * Empty input reverts to the previous value.
 */
export function InlineEdit({ value, defaultValue = '', onChange, placeholder, className, ...rest }: InlineEditProps) {
  const [text, setText] = useControllable(value, defaultValue, onChange);
  const ref = useRef<HTMLSpanElement>(null);

  // Sync the DOM text from state whenever we are not editing.
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.textContent !== text) el.textContent = text;
  }, [text]);

  const commit = () => {
    const el = ref.current;
    if (!el) return;
    const next = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!next) el.textContent = text;
    else if (next !== text) setText(next);
    else el.textContent = text;
  };

  const onKey = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      ref.current?.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (ref.current) ref.current.textContent = text;
      ref.current?.blur();
    }
  };

  return (
    <span
      ref={ref}
      role="textbox"
      tabIndex={0}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      data-placeholder={placeholder}
      className={cx('mn-inline-edit', className)}
      onBlur={commit}
      onKeyDown={onKey}
      {...rest}
    />
  );
}

/* ---------------------------------------------------------------- FormGrid */

/** Two columns on desktop, one on mobile. Give a Field `full` (or use FormGridCell) to span both. */
export function FormGrid({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('mn-form-grid', className)} {...rest}>
      {children}
    </div>
  );
}

export interface FormGridCellProps extends HTMLAttributes<HTMLDivElement> {
  /** Span both columns. */
  full?: boolean;
}

/** A grid cell for content that is not a Field (a checkbox row, a note). */
export function FormGridCell({ full, className, children, ...rest }: FormGridCellProps) {
  return (
    <div className={cx(full && 'is-full', className)} {...rest}>
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- Fieldset */

export interface FieldsetProps extends Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'title'> {
  /** Group title, e.g. "Demographics". */
  title: ReactNode;
  /** Icon that names the group. */
  icon?: IconType;
}

/** Groups related fields under a titled heading. Disabling the fieldset disables every control inside. */
export function Fieldset({ title, icon: Icon, className, children, ...rest }: FieldsetProps) {
  const id = useId();
  return (
    <fieldset className={cx('mn-fieldset', className)} aria-labelledby={id} {...rest}>
      <p className="mn-fieldset-title" id={id}>
        {Icon && <Icon aria-hidden />}
        {title}
      </p>
      {children}
    </fieldset>
  );
}
