import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { BulkBar, Button, Chip, cx, MenuSelect, Pagination, SearchInput, Table, type TableColumn, type TableSort } from '@/zapkart';
import { useSession } from '@admin/state/Session';
import { LoadError, State, type StateProps } from './States';

export interface ResourceColumn<T> extends TableColumn<T> {
  /** Leave the column out on small screens. */
  hide?: 'phone' | 'tablet';
}

export interface ResourceFilter<T> {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  test: (row: T, value: string) => boolean;
}

/** One choice for every table, remembered on this computer. */
const ROWS_KEY = 'zapkart-admin-rows';
const savedRows = () => { try { const n = Number(localStorage.getItem(ROWS_KEY)); return [10, 20, 50, 100].includes(n) ? n : 20; } catch { return 20; } };
const saveRows = (n: number) => { try { localStorage.setItem(ROWS_KEY, String(n)); } catch { /* private window */ } };

export interface ResourceTableProps<T> {
  /** Read by screen readers. */
  label: string;
  /** "orders", "products": used in counts and messages. */
  noun: string;
  rows: T[];
  columns: ResourceColumn<T>[];
  rowKey: (row: T) => string;
  search?: { placeholder: string; text: (row: T) => string };
  filters?: ResourceFilter<T>[];
  /** Filters that start switched on. */
  defaultFilters?: Record<string, string>;
  defaultSort?: TableSort;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  bulkActions?: (keys: string[], clear: () => void) => ReactNode;
  /** Right end of the toolbar. */
  tools?: ReactNode;
  /** Nothing to show at all (not a filter result). */
  empty: StateProps;
  /** Which tab or view is on. Changing it starts at page 1 and keeps the table, search and filters in place. */
  view?: string;
  /** Data the cells read besides their own row. Cells redraw only when their row or one of these changes. */
  uses?: unknown[];
  /** Many columns: phones scroll sideways instead of squeezing them. */
  wide?: boolean;
  /** Replaces the table, for a board or a grid that shares the same search and filters. */
  render?: (rows: T[]) => ReactNode;
  /** Rows coming from the API: still loading, or the request failed (with a way to try again). */
  source?: { loading: boolean; failed: boolean; retry: () => void };
}

const ALL = 'all';

/**
 * The list behind every module: search, filters, sorting, selection, pages, and the four
 * moments a list can be in (loading, empty, nothing found, failed).
 */
export function ResourceTable<T>({
  label, noun, rows: given, columns, rowKey, search, filters = [], defaultFilters = {}, defaultSort, onRowClick, rowClassName, bulkActions, tools, empty, render, wide, view, uses, source,
}: ResourceTableProps<T>) {
  const { screen } = useSession();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>(defaultFilters);
  const [chosenSort, setSort] = useState<TableSort | null>();
  const sort = chosenSort === undefined ? defaultSort ?? null : chosenSort;
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [shownView, setShownView] = useState(view);
  if (shownView !== view) { setShownView(view); setPage(1); setSelected([]); }

  const rows = screen === 'empty' ? [] : given;
  const loading = screen === 'loading' || !!source?.loading;
  const failed = screen === 'error' || !!source?.failed;
  const active = filters.filter((f) => (picked[f.id] ?? ALL) !== ALL);

  const found = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = rows.filter((r) => {
      const text = search && words.length ? search.text(r).toLowerCase() : '';
      return words.every((w) => text.includes(w)) && active.every((f) => f.test(r, picked[f.id]));
    });
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!col) return list;
    const val = (r: T) => (col.sortValue ? col.sortValue(r) : (r as Record<string, unknown>)[col.key]);
    const dir = sort.direction === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const [x, y] = [val(a), val(b)];
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'en', { numeric: true })) * dir;
    });
  }, [rows, query, search, active, picked, sort, columns]);

  const [pageSize, setPageSize] = useState(savedRows);
  const pages = Math.max(1, Math.ceil(found.length / pageSize));
  const current = Math.min(page, pages);
  const shown = found.slice((current - 1) * pageSize, current * pageSize);
  // The first row in view stays in view when the number of rows changes
  const resize = (size: number) => { setPage(Math.floor(((current - 1) * pageSize) / size) + 1); setPageSize(size); saveRows(size); };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector('.mn-table-wrap')?.scrollTo(0, 0); }, [current, query, chosenSort, picked, view]);
  const narrowed = query.trim() !== '' || active.length > 0;
  const clearAll = () => { setQuery(''); setPicked(Object.fromEntries(filters.map((f) => [f.id, ALL]))); setPage(1); };

  // Finished cells are kept per row. A tick or a page change then leaves the other rows alone.
  const cols = useMemo(() => columns.map(({ hide, className, render: draw, ...c }) => {
    const done = new WeakMap<object, ReactNode>();
    return {
      ...c, className: cx(className, hide && `adm-hide-${hide}`),
      render: draw && ((row: T, i: number) => { const key = row as object; if (!done.has(key)) done.set(key, draw(row, i)); return done.get(key); }),
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/use-memo
  }), [...(uses ?? [columns]), view]);
  const none = !loading && !failed && rows.length === 0;
  const picking = !!bulkActions && selected.length > 0;

  const nothing = <State art="no-results" title={`No ${noun} match`} text={query.trim() ? `Nothing matches “${query.trim()}”${active.length ? ' with these filters' : ''}. Check the spelling or clear the search.` : 'Try removing a filter.'} actions={<Button onClick={clearAll}>Clear search and filters</Button>} />;

  return (
    <div ref={box} className={cx('mn-card adm-list adm-list--rows', wide && 'is-wide')}>
      <div className={cx('adm-list-bar', none && 'is-off', picking && 'is-picking')} inert={none}>
        {search && (
          <SearchInput wrapperClassName="adm-list-search" value={query} placeholder={search.placeholder} aria-label={search.placeholder} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
        )}
        {filters.map((f) => {
          const value = picked[f.id] ?? ALL;
          const on = value !== ALL;
          return (
            <MenuSelect
              key={f.id} aria-label={f.label} value={value}
              options={[{ value: ALL, label: 'All' }, ...f.options]}
              onChange={(v) => { setPicked({ ...picked, [f.id]: v }); setPage(1); }}
              trigger={(o) => <Chip caret active={on} field={on ? f.label : undefined}>{on ? o?.label : f.label}</Chip>}
            />
          );
        })}
        {narrowed && <Button variant="ghost" icon={X} onClick={clearAll}>Clear</Button>}
        {tools && <div className="adm-list-tools">{tools}</div>}
        {/* Sits over the search bar, so ticking a row never pushes the table down */}
        {picking && <div className="adm-list-bulk"><BulkBar count={selected.length} onClear={() => setSelected([])}>{bulkActions(selected, () => setSelected([]))}</BulkBar></div>}
      </div>
      {none ? <State {...empty} /> : render && !loading && !failed ? (found.length ? render(found) : nothing) : (
        <>
          <Table
            caption={label} columns={cols} rows={failed || loading ? [] : shown} rowKey={(r) => rowKey(r)} wrap="flush" manualSort sort={sort}
            onSortChange={(s) => { setSort(s); setPage(1); }} loading={loading} loadingRows={8} selectable={!!bulkActions} selected={selected} onSelectedChange={setSelected}
            onRowClick={onRowClick} rowClassName={rowClassName} error={failed ? <LoadError what={noun} onRetry={source?.failed ? source.retry : undefined} /> : undefined} empty={nothing}
          />
          {!loading && !failed && found.length > 0 && (
            <div className="adm-list-foot">
              <Pagination page={current} onChange={setPage} total={found.length} pageSize={pageSize} onPageSizeChange={resize} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
