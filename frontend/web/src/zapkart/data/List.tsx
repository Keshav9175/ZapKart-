import {
  Children, createContext, isValidElement, useContext, type HTMLAttributes, type KeyboardEvent, type LiHTMLAttributes,
  type MouseEvent, type ReactElement, type ReactNode,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cx, useControllable } from '../core/utils';
import { Count, Dot } from './Indicators';

interface ListContextValue {
  selectable: boolean;
  listbox: boolean;
  selected?: string;
  select: (value: string) => void;
  checkable: boolean;
  checked: string[];
  setChecked: (next: string[]) => void;
}

const ListContext = createContext<ListContextValue | null>(null);

export interface ListProps extends Omit<HTMLAttributes<HTMLUListElement>, 'onChange' | 'defaultValue' | 'defaultChecked'> {
  /** Single selection (the row whose detail is open). Turns on click/Enter selection. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Force single selection on/off. Defaults to on when value, defaultValue or onChange is given. */
  selectable?: boolean;
  /** Show a checkbox on every row (bulk actions) and a select-all on each <ListGroup>. */
  checkable?: boolean;
  checked?: string[];
  defaultChecked?: string[];
  onCheckedChange?: (values: string[]) => void;
}

/**
 * Entity rows: checkbox, avatar or logo, two lines of text and a signal on the right.
 * Arrow keys move between rows; Enter or Space selects.
 */
export function List({
  value, defaultValue, onChange, selectable, checkable = false, checked, defaultChecked, onCheckedChange,
  className, children, onKeyDown, ...rest
}: ListProps) {
  const isSelectable = selectable ?? (value !== undefined || defaultValue !== undefined || onChange !== undefined);
  const [selected, select] = useControllable<string | undefined>(value, defaultValue, onChange as ((v: string | undefined) => void) | undefined);
  const [checkedValues, setChecked] = useControllable<string[]>(checked, defaultChecked ?? [], onCheckedChange);
  // A listbox can't hold checkboxes, so checkable lists keep list semantics and mark the open row with aria-current.
  const listbox = isSelectable && !checkable;

  const handleKey = (e: KeyboardEvent<HTMLUListElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT') return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(':scope > .mn-list-item[tabindex]')];
    if (!items.length) return;
    e.preventDefault();
    const at = items.indexOf(target.closest('.mn-list-item') as HTMLElement);
    const next =
      e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? Math.min(items.length - 1, at + 1) : Math.max(0, at - 1);
    items[next]?.focus();
  };

  return (
    <ListContext.Provider
      value={{
        selectable: isSelectable,
        listbox,
        selected,
        select: (v) => select(v),
        checkable,
        checked: checkedValues,
        setChecked,
      }}
    >
      <ul className={cx('mn-list', className)} role={listbox ? 'listbox' : undefined} onKeyDown={handleKey} {...rest}>
        {children}
      </ul>
    </ListContext.Provider>
  );
}

export interface ListItemProps extends Omit<LiHTMLAttributes<HTMLLIElement>, 'title' | 'value'> {
  /** Row id. Needed for selection and checkboxes. */
  value?: string;
  /** Primary line (P1 item title). */
  title: ReactNode;
  /** Secondary line: age, sex, MRN, role. */
  sub?: ReactNode;
  /** Right side: one signal <Tag>, a <Status>, a time. */
  meta?: ReactNode;
  /** Avatar, AvatarCombo or IconBox before the text. */
  leading?: ReactNode;
  /** Blue dot before the title. `true` = "New"; pass a string for another label ("Unread"). */
  dot?: boolean | string;
  /** Override selection state (otherwise read from the parent <List>). */
  selected?: boolean;
  /** Accessible label for the row checkbox. Defaults to "Select {title}". */
  checkLabel?: string;
  /** Extra content under the sub line (flags, chips). */
  children?: ReactNode;
}

/** One entity row. Use inside <List>. */
export function ListItem({
  value, title, sub, meta, leading, dot, selected, checkLabel, className, children, onClick, onKeyDown, style, ...rest
}: ListItemProps) {
  const ctx = useContext(ListContext);
  const hasCheck = !!ctx?.checkable && value != null;
  const hasLeading = leading != null;
  const canSelect = !!ctx?.selectable && value != null;
  const isSelected = selected ?? (canSelect && ctx?.selected === value);
  const interactive = canSelect || !!onClick;
  const isChecked = hasCheck && ctx!.checked.includes(value!);

  const activate = (e: MouseEvent<HTMLLIElement>) => {
    if (canSelect) ctx!.select(value!);
    onClick?.(e);
  };
  const handleKey = (e: KeyboardEvent<HTMLLIElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.currentTarget.click();
    }
  };
  const toggleCheck = () => {
    if (!ctx || value == null) return;
    ctx.setChecked(isChecked ? ctx.checked.filter((v) => v !== value) : [...ctx.checked, value]);
  };

  const columns = hasCheck && hasLeading ? undefined : hasCheck || hasLeading ? 'simple' : 'bare';

  return (
    <li
      className={cx('mn-list-item', columns === 'simple' && 'mn-list-item--simple', isSelected && 'is-selected', className)}
      style={columns === 'bare' ? { gridTemplateColumns: 'minmax(0, 1fr) auto', ...style } : style}
      tabIndex={interactive ? 0 : undefined}
      role={ctx?.listbox ? 'option' : undefined}
      aria-selected={ctx?.listbox ? isSelected : undefined}
      aria-current={!ctx?.listbox && canSelect && isSelected ? 'true' : undefined}
      onClick={interactive ? activate : undefined}
      onKeyDown={interactive ? handleKey : onKeyDown}
      {...rest}
    >
      {hasCheck && (
        <input
          className="mn-checkbox"
          type="checkbox"
          checked={isChecked}
          onChange={toggleCheck}
          onClick={(e) => e.stopPropagation()}
          aria-label={checkLabel ?? `Select ${typeof title === 'string' ? title : 'row'}`}
        />
      )}
      {leading}
      <div className="mn-list-main">
        <div className="mn-list-title">
          {dot && <Dot tone="primary" aria-label={typeof dot === 'string' ? dot : 'New'} />}
          <span>{title}</span>
        </div>
        {sub != null && <div className="mn-list-sub">{sub}</div>}
        {children}
      </div>
      <div className="mn-list-meta">{meta}</div>
    </li>
  );
}

export interface ListGroupProps extends Omit<HTMLAttributes<HTMLLIElement>, 'title'> {
  /** Group label: "Due this week". */
  title: ReactNode;
  /** Number shown after the label. Defaults to the number of rows inside; pass null to hide. */
  count?: ReactNode;
  /** Chevron that hides and shows the rows. */
  collapsible?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The <ListItem>s in this group. */
  children?: ReactNode;
}

/** A soft header row with a count; in a checkable list it carries the select-all for its rows. */
export function ListGroup({
  title, count, collapsible, open, defaultOpen = true, onOpenChange, className, children, ...rest
}: ListGroupProps) {
  const ctx = useContext(ListContext);
  const [isOpen, setOpen] = useControllable(open, defaultOpen, onOpenChange);
  const items = Children.toArray(children).filter(isValidElement) as ReactElement<{ value?: string }>[];
  const values = items.map((c) => c.props.value).filter((v): v is string => typeof v === 'string');
  const shownCount = count === undefined ? items.length : count;

  const nChecked = ctx ? values.filter((v) => ctx.checked.includes(v)).length : 0;
  const all = values.length > 0 && nChecked === values.length;
  const some = nChecked > 0 && !all;
  const toggleAll = () => {
    if (!ctx) return;
    const rest = ctx.checked.filter((v) => !values.includes(v));
    ctx.setChecked(all ? rest : [...rest, ...values]);
  };

  return (
    <>
      <li className={cx('mn-list-group', className)} role={ctx?.listbox ? 'presentation' : undefined} {...rest}>
        {ctx?.checkable && values.length > 0 && (
          <input
            className="mn-checkbox"
            type="checkbox"
            checked={all}
            ref={(el) => {
              if (el) el.indeterminate = some;
            }}
            onChange={toggleAll}
            aria-label={`Select all in ${typeof title === 'string' ? title : 'group'}`}
          />
        )}
        {collapsible ? (
          <button type="button" className="mn-list-group-toggle" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
            <ChevronDown aria-hidden />
            {title}
          </button>
        ) : (
          title
        )}
        {shownCount != null && <Count>{shownCount}</Count>}
      </li>
      {isOpen && children}
    </>
  );
}
