import { useRef, useState, type HTMLAttributes, type KeyboardEvent } from 'react';
import { cx, useControllable } from '../core/utils';
import { Token } from '../data/Tag';
import { useFieldControl } from './Field';

/* -------------------------------------------------------------- Tag input */

export interface TagInputProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> {
  value?: string[];
  defaultValue?: string[];
  onChange?: (tags: string[]) => void;
  placeholder?: string;
  /** Mark some tags blue, e.g. the default channel. */
  tokenTone?: (tag: string) => 'neutral' | 'primary';
  /** Reject or transform a new tag; return null to reject. */
  validate?: (tag: string) => string | null;
  /** Allow the same tag twice. Default false. */
  allowDuplicates?: boolean;
  disabled?: boolean;
  id?: string;
}

/** Free-form list of short values. Enter or comma adds, Backspace on an empty input removes the last. */
export function TagInput({
  value, defaultValue = [], onChange, placeholder = 'Add', tokenTone, validate, allowDuplicates, disabled, id, className, ...rest
}: TagInputProps) {
  const [tags, setTags] = useControllable(value, defaultValue, onChange);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { invalid, ...wired } = useFieldControl({ id, disabled });

  const add = (raw: string) => {
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = [...tags];
    for (const p of parts) {
      const tag = validate ? validate(p) : p;
      if (tag === null) continue;
      if (!allowDuplicates && next.some((t) => t.toLowerCase() === tag.toLowerCase())) continue;
      next.push(tag);
    }
    if (next.length !== tags.length) setTags(next);
    setDraft('');
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && draft.trim()) {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && tags.length) {
      setTags(tags.slice(0, -1));
    }
  };

  return (
    <div
      className={cx('mn-tag-input', invalid && 'is-invalid', wired.disabled && 'is-disabled', className)}
      onClick={() => inputRef.current?.focus()}
      {...rest}
    >
      {tags.map((t, i) => (
        <Token key={`${t}-${i}`} tone={tokenTone?.(t) ?? 'neutral'} onRemove={wired.disabled ? undefined : () => setTags(tags.filter((_, j) => j !== i))}>
          {t}
        </Token>
      ))}
      <input
        ref={inputRef}
        {...wired}
        placeholder={placeholder}
        aria-label={wired.id ? undefined : placeholder}
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(',')) add(v);
          else setDraft(v);
        }}
        onKeyDown={onKey}
        onBlur={() => draft.trim() && add(draft)}
      />
    </div>
  );
}
