import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { Portal } from '../core/Portal';
import { cx, useEscape, useFocusTrap, useScrollLock } from '../core/utils';
import type { IconType } from '../core/types';

export interface CommandItem {
  id: string;
  /** Text that is searched and highlighted. */
  label: string;
  /** Heading the item is listed under (Patients, Actions, Settings). */
  group?: string;
  icon?: IconType;
  /** Anything before the label instead of an icon (an avatar). */
  leading?: ReactNode;
  /** P3 text on the right (MRN). */
  description?: string;
  /** Extra words that should match, e.g. "dob birthday". */
  keywords?: string;
  shortcut?: ReactNode;
  onSelect?: () => void;
}

export interface CommandPaletteProps {
  items: CommandItem[];
  /** Modal mode: shown when true. Ignored with `inline`. */
  open?: boolean;
  onClose?: () => void;
  /** Called with the chosen item (after its own onSelect). The palette then closes. */
  onSelect?: (item: CommandItem) => void;
  /** Render in place without the overlay (docs, onboarding). */
  inline?: boolean;
  placeholder?: string;
  defaultQuery?: string;
  /** Shown when nothing matches. */
  emptyText?: ReactNode;
  /** Max items per group (default 6). */
  limit?: number;
  className?: string;
  'aria-label'?: string;
}

function matches(item: CommandItem, q: string) {
  if (!q) return true;
  return [item.label, item.keywords, item.description, item.group].some((s) => s?.toLowerCase().includes(q));
}

function highlight(label: string, q: string): ReactNode {
  if (!q) return label;
  const i = label.toLowerCase().indexOf(q);
  if (i < 0) return label;
  return (
    <>
      {label.slice(0, i)}
      <b>{label.slice(i, i + q.length)}</b>
      {label.slice(i + q.length)}
    </>
  );
}

/**
 * Search patients, actions and settings from anywhere. Open it with `useCommandPalette()` (Ctrl/⌘ K).
 * Arrow keys move, Enter opens, Escape closes; focus returns to where it was.
 */
export function CommandPalette({
  items, open = false, onClose, onSelect, inline, placeholder = 'Search patients, actions, settings…', defaultQuery = '',
  emptyText, limit = 6, className, 'aria-label': label = 'Command palette',
}: CommandPaletteProps) {
  const visible = inline || open;
  const [query, setQuery] = useState(defaultQuery);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const base = useId();
  const modal = !inline && open;

  useEscape(() => onClose?.(), modal);
  useScrollLock(modal);
  useFocusTrap(boxRef, modal);

  // Fresh search each time the modal opens.
  useEffect(() => {
    if (modal) {
      setQuery(defaultQuery);
      setActive(0);
    }
  }, [modal, defaultQuery]);

  const q = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    items.filter((it) => matches(it, q)).forEach((it) => {
      const g = it.group ?? '';
      const list = map.get(g) ?? [];
      if (list.length < limit) list.push(it);
      map.set(g, list);
    });
    return [...map.entries()].map(([name, list]) => ({ name, items: list }));
  }, [items, q, limit]);
  const flat = groups.flatMap((g) => g.items);
  const current = Math.min(active, Math.max(0, flat.length - 1));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const choose = (item: CommandItem | undefined) => {
    if (!item) return;
    item.onSelect?.();
    onSelect?.(item);
    if (!inline) onClose?.();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!flat.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((current + 1) % flat.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((current - 1 + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(flat[current]);
    }
  };

  if (!visible) return null;

  let index = -1;
  const box = (
    <div ref={boxRef} className={cx('mn-command', className)} role={inline ? 'search' : undefined}>
      <div className="mn-command-input">
        <Search aria-hidden />
        <input
          data-autofocus
          role="combobox"
          aria-expanded={flat.length > 0}
          aria-controls={`${base}-list`}
          aria-activedescendant={flat.length ? `${base}-opt-${current}` : undefined}
          aria-autocomplete="list"
          aria-label={label}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKey}
        />
        <span className="mn-kbd">Esc</span>
      </div>
      <div className="mn-command-list" id={`${base}-list`} role="listbox" aria-label={label} ref={listRef}>
        {flat.length === 0 && (
          <p className="mn-command-empty mn-t-meta">{emptyText ?? <>No results for “{query.trim()}”</>}</p>
        )}
        {groups.map((g) => (
          <div key={g.name || '_'} role="group" aria-label={g.name || undefined}>
            {g.name && <div className="mn-menu-label" role="presentation">{g.name}</div>}
            {g.items.map((it) => {
              index += 1;
              const i = index;
              const Icon = it.icon;
              return (
                <button
                  key={it.id}
                  id={`${base}-opt-${i}`}
                  data-index={i}
                  type="button"
                  role="option"
                  aria-selected={i === current}
                  tabIndex={-1}
                  className={cx('mn-menu-item', i === current && 'is-focused')}
                  onMouseMove={() => i !== current && setActive(i)}
                  onClick={() => choose(it)}
                >
                  {Icon && <Icon aria-hidden />}
                  {it.leading}
                  <span>{highlight(it.label, q)}</span>
                  {it.description && <span className="mn-option-desc">{it.description}</span>}
                  {it.shortcut && <span className="mn-kbd">{it.shortcut}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mn-command-foot" aria-hidden>
        <span><span className="mn-kbd">↑</span><span className="mn-kbd">↓</span>navigate</span>
        <span><span className="mn-kbd">↵</span>open</span>
        <span><span className="mn-kbd">Esc</span>close</span>
      </div>
    </div>
  );

  if (inline) return box;
  return (
    <Portal>
      <div
        className="mn-overlay mn-overlay--command is-open"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        {box}
      </div>
    </Portal>
  );
}

export interface UseCommandPaletteOptions {
  /** Bind Ctrl K / ⌘ K (default true). */
  hotkey?: boolean;
}

/** Open state for a CommandPalette, toggled by Ctrl/⌘ K anywhere on the page. */
export function useCommandPalette({ hotkey = true }: UseCommandPaletteOptions = {}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!hotkey) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hotkey]);
  const show = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  return { open, setOpen, show, close, toggle };
}
