import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { asset, cx, useClickOutside } from '../core/utils';
import type { IconType } from '../core/types';
import { SearchInput } from '../forms/Input';
import type { Tint } from './types';

export interface Suggestion {
  id: string;
  label: string;
  /** Second line: pack and price, or "Category". */
  meta?: string;
  image?: string;
  icon?: IconType;
  tint?: Tint;
}

export interface SuggestionGroup {
  id: string;
  label: string;
  items: Suggestion[];
  /** list: rows with a picture · chips: short words side by side. */
  layout?: 'list' | 'chips';
}

/* ------------------------------------------------------ SearchSuggestions */

export interface SearchSuggestionsProps {
  /** id of the listbox, referenced by the input. */
  id: string;
  groups: SuggestionGroup[];
  /** Keyboard-highlighted option. */
  activeId?: string;
  onPick: (item: Suggestion, group: SuggestionGroup) => void;
  /** Shown when nothing matches. */
  emptyText?: string;
  className?: string;
}

const optionId = (listId: string, groupId: string, itemId: string) => `${listId}-${groupId}-${itemId}`;

/** The panel under the search box: recent and popular searches, then live matches while typing. */
export function SearchSuggestions({ id, groups, activeId, onPick, emptyText, className }: SearchSuggestionsProps) {
  return (
    <div id={id} role="listbox" aria-label="Search suggestions" className={cx('mn-searchpop', className)}>
      {groups.length === 0 && emptyText && <p className="mn-searchpop-empty" role="option" aria-selected={false} aria-disabled>{emptyText}</p>}
      {groups.map((g) => (
        <div key={g.id} role="group" aria-labelledby={`${id}-${g.id}`} className={cx('mn-searchpop-group', g.layout === 'chips' && 'mn-searchpop-group--chips')}>
          <span id={`${id}-${g.id}`} className="mn-searchpop-label">{g.label}</span>
          {g.items.map((item) => {
            const oid = optionId(id, g.id, item.id);
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                id={oid}
                role="option"
                aria-selected={activeId === oid}
                className={cx('mn-searchpop-item', activeId === oid && 'is-active')}
                // Keep focus in the input so the keyboard keeps working after a click.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onPick(item, g)}
              >
                {(item.image || (Icon && g.layout !== 'chips')) && (
                  <span className={cx('mn-searchpop-thumb', `mn-tint--${item.tint ?? 'oat'}`)}>
                    {item.image ? <img src={asset(item.image)} alt="" width={40} height={40} /> : Icon && <Icon aria-hidden />}
                  </span>
                )}
                {Icon && g.layout === 'chips' && <Icon aria-hidden />}
                <span className="u-truncate">{item.label}</span>
                {item.meta && <span className="mn-searchpop-meta">{item.meta}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- SearchBar */

export interface SearchBarProps {
  /** Groups to show for the current text. An empty query returns recent and popular searches. */
  suggest: (query: string) => SuggestionGroup[];
  onPick: (item: Suggestion, group: SuggestionGroup) => void;
  /** Enter without a highlighted suggestion. */
  onSubmit: (query: string) => void;
  initialQuery?: string;
  placeholder?: string;
  className?: string;
}

/** Search box with suggestions. Arrow keys move through them, Enter picks, Escape closes. */
export function SearchBar({ suggest, onPick, onSubmit, initialQuery = '', placeholder = 'Search for milk, atta, chips…', className }: SearchBarProps) {
  const listId = useId();
  const root = useRef<HTMLFormElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const close = () => {
    setOpen(false);
    setActive(-1);
  };
  useClickOutside([root], close, open);

  const groups = open ? suggest(query) : [];
  const options = groups.flatMap((g) => g.items.map((item) => ({ item, group: g, oid: optionId(listId, g.id, item.id) })));

  const pick = (item: Suggestion, group: SuggestionGroup) => {
    setQuery(item.label);
    close();
    onPick(item, group);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return setOpen(true);
      if (!options.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = (active + step + options.length) % options.length;
      setActive(active === -1 && step === -1 ? options.length - 1 : next);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') close();
  };

  return (
    <form
      ref={root}
      role="search"
      className={cx('mn-searchbar', className)}
      onSubmit={(e) => {
        e.preventDefault();
        const chosen = options[active];
        if (chosen) return pick(chosen.item, chosen.group);
        if (!query.trim()) return;
        close();
        onSubmit(query.trim());
      }}
    >
      <SearchInput
        size="lg"
        value={query}
        placeholder={placeholder}
        aria-label="Search products"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={options[active]?.oid}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <SearchSuggestions
          id={listId}
          groups={groups}
          activeId={options[active]?.oid}
          onPick={pick}
          emptyText={query.trim() ? `Nothing matches “${query.trim()}”. Try a shorter word.` : undefined}
        />
      )}
    </form>
  );
}
