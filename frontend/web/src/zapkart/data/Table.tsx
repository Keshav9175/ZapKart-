import { Fragment, useMemo, type CSSProperties, type HTMLAttributes, type ReactNode, type TableHTMLAttributes } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react';
import { cx, useControllable } from '../core/utils';

export type SortDirection = 'asc' | 'desc';

export interface TableSort {
  key: string;
  direction: SortDirection;
}

export interface TableColumn<T> {
  /** Unique id. Also the default field read from each row. */
  key: string;
  /** Header content. */
  header: ReactNode;
  /** Screen-reader header when `header` is empty or an icon. */
  srHeader?: string;
  /** Cell content. Defaults to `row[key]`. */
  render?: (row: T, index: number) => ReactNode;
  /** Clicking the header sorts by this column. */
  sortable?: boolean;
  /** Value used for sorting. Defaults to `row[key]`. */
  sortValue?: (row: T) => string | number | Date | null | undefined;
  /** Right-aligned, tabular figures. Use for every number you compare down a column. */
  numeric?: boolean;
  align?: 'left' | 'center' | 'right';
  /** Shrink to content (checkbox, icon, action columns). */
  shrink?: boolean;
  /** Shaded column (the one metric to compare). */
  shade?: boolean;
  /** Hairline on the left, to start a column group. */
  divider?: boolean;
  /** Semibold cell text (the row's name). */
  strong?: boolean;
  /** Column width (even px number or any CSS length). */
  width?: number | string;
  className?: string;
}

export interface TableHeaderGroup {
  /** Group label; leave empty for columns outside any group. */
  header?: ReactNode;
  /** How many data columns it spans. */
  span: number;
  shade?: boolean;
  divider?: boolean;
}

export interface TableProps<T> extends Omit<TableHTMLAttributes<HTMLTableElement>, 'children'> {
  columns: TableColumn<T>[];
  rows: T[];
  /** Stable id per row: a field name or a function. */
  rowKey: keyof T | ((row: T, index: number) => string);

  /** Grouped header row above the column headers ("Last 7 days", "Amounts"). */
  headerGroups?: TableHeaderGroup[];
  /** Insert a shaded group row whenever this value changes (e.g. lab panel "Chemistry"). */
  groupBy?: (row: T) => ReactNode;
  /** Stable key for groupBy when it returns JSX (JSX is compared by reference). Defaults to the groupBy value. */
  groupKey?: (row: T) => string | number;

  /** Checkbox column with select-all (indeterminate when partly selected). */
  selectable?: boolean;
  selected?: string[];
  defaultSelected?: string[];
  onSelectedChange?: (keys: string[]) => void;

  sort?: TableSort | null;
  defaultSort?: TableSort | null;
  onSortChange?: (sort: TableSort | null) => void;
  /** Rows arrive already sorted (server-side); headers only report the change. */
  manualSort?: boolean;

  /** Visual style: default hairlines · minimal (no wrap border, no hover fill) · bordered (cell grid) · soft (row cards). */
  variant?: 'default' | 'minimal' | 'bordered' | 'soft';
  /** With no rows: skeleton rows. With rows: dims them and shows a refresh bar. */
  loading?: boolean;
  /** Skeleton row count while loading. Default 5. */
  loadingRows?: number;
  /** Shown in a full-width row instead of the body (failed load). */
  error?: ReactNode;
  /** Content of the expanded panel under a row. Adds a chevron column. */
  renderExpanded?: (row: T, index: number) => ReactNode;
  expanded?: string[];
  defaultExpanded?: string[];
  onExpandedChange?: (keys: string[]) => void;

  /** compact 32px rows · default 40px · comfortable 48px. */
  density?: 'compact' | 'default' | 'comfortable';
  striped?: boolean;
  /** Header sticks while the wrap scrolls. Default true. */
  stickyHeader?: boolean;
  /** Screen-reader caption. */
  caption?: ReactNode;
  /** Bar under the table: counts, pagination. */
  footer?: ReactNode;
  /** Shown in a full-width row when `rows` is empty. */
  empty?: ReactNode;
  /** Wrap in a bordered, scrollable `.mn-table-wrap` (default), borderless ('flush'), or nothing (false). */
  wrap?: boolean | 'flush';
  /** Max height of the wrap, so the sticky header has something to stick in. */
  maxHeight?: number | string;
  wrapClassName?: string;
  onRowClick?: (row: T, index: number) => void;
  rowClassName?: (row: T, index: number) => string | undefined;
}

function compare(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function cellOf<T>(row: T, key: string): ReactNode {
  const v = (row as Record<string, unknown>)[key];
  if (v == null || typeof v === 'boolean') return null;
  if (v instanceof Date) return v.toLocaleDateString();
  if (typeof v === 'object') return v as ReactNode;
  return String(v);
}

/**
 * Data table: sticky header, hairline rows, right-aligned numbers, sortable headers,
 * row selection with select-all, grouped headers and group rows.
 */
export function Table<T>({
  columns, rows, rowKey, headerGroups, groupBy, groupKey, selectable, selected, defaultSelected, onSelectedChange,
  sort, defaultSort = null, onSortChange, manualSort, density = 'default', striped, stickyHeader = true, caption,
  footer, empty, variant = 'default', loading, loadingRows = 5, error, renderExpanded, expanded, defaultExpanded, onExpandedChange, wrap = true, maxHeight, wrapClassName, onRowClick, rowClassName, className, ...rest
}: TableProps<T>) {
  const [sel, setSel] = useControllable<string[]>(selected, defaultSelected ?? [], onSelectedChange);
  const [open, setOpen] = useControllable<string[]>(expanded, defaultExpanded ?? [], onExpandedChange);
  const toggleOpen = (k: string) => setOpen(open.includes(k) ? open.filter((x) => x !== k) : [...open, k]);
  const [currentSort, setSort] = useControllable<TableSort | null>(sort, defaultSort, onSortChange);

  const keyOf = (row: T, i: number) => (typeof rowKey === 'function' ? rowKey(row, i) : String(row[rowKey]));

  const shown = useMemo(() => {
    const indexed = rows.map((row, i) => ({ row, i }));
    if (!currentSort || manualSort) return indexed;
    const col = columns.find((c) => c.key === currentSort.key);
    if (!col) return indexed;
    const val = (r: T) => (col.sortValue ? col.sortValue(r) : (r as Record<string, unknown>)[col.key]);
    const dir = currentSort.direction === 'asc' ? 1 : -1;
    return [...indexed].sort((a, b) => compare(val(a.row), val(b.row)) * dir || a.i - b.i);
  }, [rows, columns, currentSort, manualSort]);

  const allKeys = shown.map(({ row, i }) => keyOf(row, i));
  const nSel = allKeys.filter((k) => sel.includes(k)).length;
  const allOn = allKeys.length > 0 && nSel === allKeys.length;
  const someOn = nSel > 0 && !allOn;
  const toggleAll = () => {
    const others = sel.filter((k) => !allKeys.includes(k));
    setSel(allOn ? others : [...others, ...allKeys]);
  };
  const toggleRow = (k: string) => setSel(sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]);

  const onHeader = (key: string) => {
    if (!currentSort || currentSort.key !== key) setSort({ key, direction: 'asc' });
    else if (currentSort.direction === 'asc') setSort({ key, direction: 'desc' });
    else setSort(null);
  };

  const colSpan = columns.length + (selectable ? 1 : 0) + (renderExpanded ? 1 : 0);
  const alignCls = (c: TableColumn<T>) =>
    cx(c.numeric && 'is-num', c.align === 'center' && 'is-center');
  const cellStyle = (c: TableColumn<T>): CSSProperties | undefined =>
    c.align === 'right' && !c.numeric ? { textAlign: 'right' } : undefined;

  const selectAll = (
    <input
      className="mn-checkbox"
      type="checkbox"
      checked={allOn}
      ref={(el) => {
        if (el) el.indeterminate = someOn;
      }}
      onChange={toggleAll}
      aria-label="Select all rows"
      disabled={allKeys.length === 0}
    />
  );

  const headerCells = columns.map((c) => {
    const active = currentSort?.key === c.key ? currentSort.direction : undefined;
    const SortIcon = active === 'asc' ? ArrowUp : active === 'desc' ? ArrowDown : ArrowUpDown;
    const label = c.header === '' || c.header == null ? (c.srHeader ? <span className="u-sr">{c.srHeader}</span> : null) : c.header;
    return (
      <th
        key={c.key}
        scope="col"
        className={cx(
          alignCls(c),
          c.shrink && 'is-shrink',
          c.shade && 'is-col-shade',
          c.divider && 'is-divider',
          c.sortable && 'is-sortable',
          c.className,
        )}
        style={{ ...cellStyle(c), ...(c.width != null ? { width: c.width } : null) }}
        aria-sort={c.sortable ? (active === 'asc' ? 'ascending' : active === 'desc' ? 'descending' : 'none') : undefined}
      >
        {c.sortable ? (
          <button type="button" className="mn-th-inner mn-th-sort" data-active={active ? '' : undefined} onClick={() => onHeader(c.key)}>
            {label}
            <SortIcon aria-hidden />
          </button>
        ) : (
          label
        )}
      </th>
    );
  });

  let lastGroup: unknown = undefined;
  const body =
    error != null ? (
      <tr className="is-message">
        <td colSpan={colSpan}>{error}</td>
      </tr>
    ) : loading && shown.length === 0 ? (
      Array.from({ length: loadingRows }, (_, r) => (
        <tr key={r} className="is-skeleton" aria-hidden>
          {Array.from({ length: colSpan }, (_, c) => (
            <td key={c}>
              <span className="mn-skeleton" style={{ display: 'block', height: 12, width: `${[72, 56, 88, 64][(r + c) % 4]}%` }} />
            </td>
          ))}
        </tr>
      ))
    ) : shown.length === 0 ? (
      <tr className="is-message">
        <td colSpan={colSpan}>{empty ?? <span className="u-muted">No rows</span>}</td>
      </tr>
    ) : (
      shown.map(({ row, i }) => {
        const k = keyOf(row, i);
        const isSel = sel.includes(k);
        const g = groupBy?.(row);
        const gk = groupKey ? groupKey(row) : g;
        const groupRow =
          groupBy && g != null && gk !== lastGroup ? (
            <tr className="is-group">
              <td colSpan={colSpan}>{g}</td>
            </tr>
          ) : null;
        if (groupBy) lastGroup = gk;
        const isOpen = open.includes(k);
        return (
          <Fragment key={k}>
            {groupRow}
            <tr
              className={cx(isSel && 'is-selected', isOpen && 'is-expanded', rowClassName?.(row, i))}
              onClick={onRowClick ? () => onRowClick(row, i) : undefined}
              onKeyDown={
                onRowClick
                  ? (e) => {
                      if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
                        e.preventDefault();
                        onRowClick(row, i);
                      }
                    }
                  : undefined
              }
              tabIndex={onRowClick ? 0 : undefined}
              style={onRowClick ? { cursor: 'pointer' } : undefined}
            >
              {renderExpanded && (
                <td className="is-shrink">
                  <button
                    type="button"
                    className="mn-table-expand"
                    aria-expanded={isOpen}
                    aria-label={isOpen ? 'Collapse row' : 'Expand row'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOpen(k);
                    }}
                  >
                    <ChevronRight aria-hidden />
                  </button>
                </td>
              )}
              {selectable && (
                <td className="is-shrink">
                  <input
                    className="mn-checkbox"
                    type="checkbox"
                    checked={isSel}
                    onChange={() => toggleRow(k)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Select row ${k}`}
                  />
                </td>
              )}
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cx(alignCls(c), c.shrink && 'is-shrink', c.shade && 'is-col-shade', c.divider && 'is-divider', c.strong && 'mn-cell-strong', c.className)}
                  style={cellStyle(c)}
                >
                  {c.render ? c.render(row, i) : cellOf(row, c.key)}
                </td>
              ))}
            </tr>
            {renderExpanded && isOpen && (
              <tr className="is-detail">
                <td colSpan={colSpan}>{renderExpanded(row, i)}</td>
              </tr>
            )}
          </Fragment>
        );
      })
    );

  const table = (
    <table
      className={cx(
        'mn-table',
        variant !== 'default' && `mn-table--${variant}`,
        loading && shown.length > 0 && 'is-refreshing',
        density === 'compact' && 'mn-table--compact',
        density === 'comfortable' && 'mn-table--comfortable',
        striped && 'mn-table--striped',
        !stickyHeader && 'mn-table--static-head',
        className,
      )}
      {...rest}
    >
      {caption != null && <caption className="u-sr">{caption}</caption>}
      <thead>
        {headerGroups ? (
          <>
            <tr>
              {renderExpanded && (
                <th className="is-shrink" rowSpan={2} scope="col">
                  <span className="u-sr">Expand</span>
                </th>
              )}
              {selectable && (
                <th className="is-shrink" rowSpan={2} scope="col">
                  {selectAll}
                </th>
              )}
              {headerGroups.map((g, gi) => (
                <th
                  key={gi}
                  colSpan={g.span}
                  scope={g.header != null && g.header !== '' ? 'colgroup' : undefined}
                  className={cx('mn-th-group', g.shade && 'is-col-shade', g.divider && 'is-divider')}
                >
                  {g.header}
                </th>
              ))}
            </tr>
            <tr>{headerCells}</tr>
          </>
        ) : (
          <tr>
            {renderExpanded && (
              <th className="is-shrink" scope="col">
                <span className="u-sr">Expand</span>
              </th>
            )}
            {selectable && (
              <th className="is-shrink" scope="col">
                {selectAll}
              </th>
            )}
            {headerCells}
          </tr>
        )}
      </thead>
      <tbody>{body}</tbody>
    </table>
  );

  const busy = loading && shown.length > 0 ? <div className="mn-table-busy" role="progressbar" aria-label="Refreshing" /> : null;
  if (wrap === false) return busy ? <div className="mn-table-host">{busy}{table}</div> : table;
  return (
    <TableWrap
      flush={wrap === 'flush' || variant === 'minimal'}
      footer={footer}
      maxHeight={maxHeight}
      className={cx(variant === 'soft' && 'mn-table-wrap--soft', 'mn-table-host', wrapClassName)}
      aria-busy={loading || undefined}
    >
      {busy}
      {table}
    </TableWrap>
  );
}

export interface TableWrapProps extends HTMLAttributes<HTMLDivElement> {
  /** No border or radius (table inside a card). */
  flush?: boolean;
  /** Bar under the table: counts, pagination. */
  footer?: ReactNode;
  /** Scroll height, so a sticky header has room to stick. */
  maxHeight?: number | string;
}

/** Bordered, horizontally scrolling container for a hand-written `<table className="mn-table">`. */
export function TableWrap({ flush, footer, maxHeight, className, style, children, ...rest }: TableWrapProps) {
  if (footer == null) {
    return (
      <div className={cx('mn-table-wrap', flush && 'mn-table-wrap--flush', className)} style={{ maxHeight, ...style }} {...rest}>
        {children}
      </div>
    );
  }
  // With a footer the scroll area sits inside so the footer stays put.
  return (
    <div className={cx('mn-table-wrap', flush && 'mn-table-wrap--flush', className)} style={{ overflow: 'hidden', ...style }} {...rest}>
      <div style={{ overflow: 'auto', maxHeight }}>{children}</div>
      <div className="mn-table-foot">{footer}</div>
    </div>
  );
}
