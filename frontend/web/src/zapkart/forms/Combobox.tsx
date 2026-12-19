import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { cx, useClickOutside, useControllable } from '../core/utils';
import type { IconType } from '../core/types';
import { useFloating } from '../core/floating';
import { useFieldControl } from './Field';
import type { InputSize } from './Input';

export interface ComboboxOption {
  value: string;
  /** Plain text: shown in the list, matched by search and shown in the trigger. */
  label: string;
  /** Right-aligned secondary text, e.g. a specialty or an ICD-10 code. */
  description?: ReactNode;
  /** Leading visual, e.g. <Avatar name="…" size="xs" />. */
  leading?: ReactNode;
  disabled?: boolean;
}

interface ComboboxBaseProps {
  options: ComboboxOption[];
  placeholder?: string;
  /** Icon at the start of the trigger that names the field. */
  icon?: IconType;
  /** Show a search box at the top of the list (use for long lists). */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Shown when the search has no matches. */
  emptyText?: ReactNode;
  disabled?: boolean;
  invalid?: boolean;
  /** Multi-select: tokens shown before collapsing into "+N". */
  maxTokens?: number;
  /** sm 28 · md 32 (default) · lg 40. */
  size?: InputSize;
  id?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export interface ComboboxSingleProps extends ComboboxBaseProps {
  multiple?: false;
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
}

export interface ComboboxMultiProps extends ComboboxBaseProps {
  multiple: true;
  value?: string[];
  defaultValue?: string[];
  onChange?: (value: string[]) => void;
}

export type ComboboxProps = ComboboxSingleProps | ComboboxMultiProps;

const toList = (v: string | string[] | null | undefined): string[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

/**
 * Select with an optional search box and full keyboard support
 * (arrows, Home, End, Enter, Escape). `multiple` keeps the list open and shows tokens.
 */
export function Combobox(props: ComboboxProps) {
  const {
    options, placeholder = 'Select', icon: Icon, searchable, searchPlaceholder = 'Search', emptyText = 'No matches',
    disabled, invalid, maxTokens = 2, size = 'md', className,
  } = props;
  const multi = props.multiple === true;
  const base = useId();
  const listId = `${base}-list`;
  const optId = (i: number) => `${base}-opt-${i}`;

  const [selected, setSelected] = useControllable<string[]>(
    props.value === undefined ? undefined : toList(props.value),
    toList(props.defaultValue),
    (next) => {
      if (props.multiple) props.onChange?.(next);
      else props.onChange?.(next[0] ?? '');
    },
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const wired = useFieldControl({ id: props.id, disabled }, invalid);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const byValue = (v: string) => options.find((o) => o.value === v);

  const show = () => {
    if (wired.disabled) return;
    const first = filtered.findIndex((o) => selected.includes(o.value));
    setActive(Math.max(0, first));
    setOpen(true);
  };
  const hide = (refocus = true) => {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  };

  useClickOutside([rootRef], () => hide(false), open);
  useFloating(open, triggerRef, panelRef, true);

  // Move focus into the popup when it opens.
  useEffect(() => {
    if (!open) return;
    (searchable ? searchRef.current : listRef.current)?.focus();
  }, [open, searchable]);

  // Keep the active option in view.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (o: ComboboxOption | undefined) => {
    if (!o || o.disabled) return;
    if (multi) {
      setSelected(selected.includes(o.value) ? selected.filter((v) => v !== o.value) : [...selected, o.value]);
    } else {
      setSelected([o.value]);
      hide();
    }
  };

  const step = (from: number, dir: 1 | -1) => {
    const n = filtered.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + dir * k + n) % n;
      if (!filtered[i].disabled) return i;
    }
    return from;
  };

  const onPopupKey = (e: KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); setActive((a) => step(a, 1)); break;
      case 'ArrowUp': e.preventDefault(); setActive((a) => step(a, -1)); break;
      case 'Home': e.preventDefault(); setActive(step(-1, 1)); break;
      case 'End': e.preventDefault(); setActive(step(filtered.length, -1)); break;
      case 'Enter': e.preventDefault(); choose(filtered[active]); break;
      case ' ':
        if (!searchable) { e.preventDefault(); choose(filtered[active]); }
        break;
      case 'Escape': e.preventDefault(); e.stopPropagation(); hide(); break;
      case 'Tab': hide(false); break;
      default:
        // Type a letter or two to jump to an option, like a normal list
        if (!searchable && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const now = Date.now();
          typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now };
          const hit = filtered.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
          if (hit >= 0) setActive(hit);
        }
    }
  };

  const onTriggerKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      show();
    } else if (multi && e.key === 'Backspace' && selected.length) {
      setSelected(selected.slice(0, -1));
    }
  };

  const chosen = selected.map(byValue).filter((o): o is ComboboxOption => Boolean(o));
  let display: ReactNode;
  if (!chosen.length) {
    display = <span className="is-placeholder">{placeholder}</span>;
  } else if (!multi) {
    display = <span>{chosen[0].label}</span>;
  } else {
    const shown = chosen.slice(0, maxTokens);
    const extra = chosen.length - shown.length;
    display = (
      <span className="mn-combobox-tokens">
        {shown.map((o) => (
          <span key={o.value} className="mn-token">
            {o.label}
            <span
              className="mn-token-x"
              aria-hidden
              onClick={(e) => {
                e.stopPropagation();
                setSelected(selected.filter((v) => v !== o.value));
              }}
            >
              <X />
            </span>
          </span>
        ))}
        {extra > 0 && <span className="mn-count">+{extra}</span>}
      </span>
    );
  }

  return (
    <div ref={rootRef} className={cx('mn-combobox', open && 'is-open', className)}>
      <button
        ref={triggerRef}
        type="button"
        className={cx('mn-combobox-trigger', size !== 'md' && `mn-input--${size}`, wired.invalid && 'is-invalid')}
        id={wired.id}
        disabled={wired.disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-describedby={wired['aria-describedby']}
        aria-invalid={wired['aria-invalid']}
        aria-label={props['aria-label']}
        aria-labelledby={props['aria-labelledby']}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onTriggerKey}
      >
        {Icon && <Icon aria-hidden />}
        {display}
        <ChevronDown aria-hidden />
      </button>
      {open && (
        <div ref={panelRef} popover="manual" className="mn-menu mn-floating" onKeyDown={onPopupKey}>
          {searchable && (
            <div className="mn-menu-search">
              <input
                ref={searchRef}
                className="mn-input"
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={filtered[active] ? optId(active) : undefined}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
              />
            </div>
          )}
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-multiselectable={multi || undefined}
            aria-label={props['aria-label']}
            aria-activedescendant={!searchable && filtered[active] ? optId(active) : undefined}
            tabIndex={searchable ? undefined : -1}
            className="mn-combobox-list"
          >
            {filtered.map((o, i) => {
              const isSel = selected.includes(o.value);
              return (
                <div
                  key={o.value}
                  id={optId(i)}
                  data-index={i}
                  role="option"
                  aria-selected={isSel}
                  aria-disabled={o.disabled || undefined}
                  className={cx('mn-menu-item', isSel && 'is-selected', i === active && 'is-focused', o.disabled && 'is-disabled')}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => !o.disabled && active !== i && setActive(i)}
                  onClick={() => choose(o)}
                >
                  {o.leading}
                  <span className="u-truncate">{o.label}</span>
                  {o.description && <span className="mn-option-desc">{o.description}</span>}
                </div>
              );
            })}
            {!filtered.length && <div className="mn-menu-label">{emptyText}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
