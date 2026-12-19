import { useMemo, useState, type ReactNode } from 'react';
import { Columns3, Rows2, Rows3, Rows4 } from 'lucide-react';
import { useControllable } from '../core/utils';
import { SearchInput } from '../forms/Input';
import { SegmentedControl } from '../forms/Segmented';
import { Dropdown, Menu, MenuItem } from '../navigation/Menu';
import { Pagination } from '../navigation/Breadcrumb';
import { BulkBar } from '../navigation/Bars';
import { Toolbar } from '../navigation/AppShell';
import { Button } from '../primitives/Button';
import { Chip } from './Tag';
import { Table, type TableColumn, type TableProps } from './Table';

export interface DataTableColumn<T> extends TableColumn<T> {
  /** Can be hidden from the column manager. Default true; the first column is always shown. */
  hideable?: boolean;
  /** Hidden until turned on in the column manager. */
  defaultHidden?: boolean;
}

export interface DataTableFilter<T> {
  id: string;
  label: ReactNode;
  /** Row passes when this returns true. Active filters combine with AND. */
  test: (row: T) => boolean;
}

type Density = 'compact' | 'default' | 'comfortable';

export interface DataTableProps<T>
  extends Omit<TableProps<T>, 'columns' | 'rows' | 'footer' | 'selectable' | 'density' | 'selected' | 'defaultSelected' | 'onSelectedChange'> {
  columns: DataTableColumn<T>[];
  rows: T[];
  /** Text searched for each row. Omit to hide the search box. */
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  /** Toggle chips in the toolbar. */
  filters?: DataTableFilter<T>[];
  /** Rows per page. 0 shows every row. Default 8. */
  pageSize?: number;
  /** Adds row selection; the bar shows these actions for the selected keys. */
  bulkActions?: (keys: string[], clear: () => void) => ReactNode;
  /** Noun for counts ("patients"). Default "rows". */
  noun?: string;
  /** Extra controls at the end of the toolbar. */
  actions?: ReactNode;
  /** Show the column manager. Default true. */
  columnManager?: boolean;
  /** Show the density switch. Default true. */
  densitySwitch?: boolean;
  defaultDensity?: Density;
  selected?: string[];
  defaultSelected?: string[];
  onSelectedChange?: (keys: string[]) => void;
}

const DENSITY = [
  { value: 'compact', label: 'Compact rows', icon: Rows4 },
  { value: 'default', label: 'Default rows', icon: Rows3 },
  { value: 'comfortable', label: 'Comfortable rows', icon: Rows2 },
];

/**
 * Table with the full toolbar: search, filter chips, column manager, density,
 * selection with a bulk bar, and pagination. Client-side; pass `manualSort` and your own
 * slices for server data.
 */
export function DataTable<T>({
  columns, rows, searchText, searchPlaceholder = 'Search', filters, pageSize = 8, bulkActions, noun = 'rows', actions,
  columnManager = true, densitySwitch = true, defaultDensity = 'default', selected, defaultSelected, onSelectedChange,
  empty, ...table
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>(() => columns.filter((c) => c.defaultHidden).map((c) => c.key));
  const [density, setDensity] = useState<Density>(defaultDensity);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useControllable<string[]>(selected, defaultSelected ?? [], onSelectedChange);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tests = (filters ?? []).filter((f) => active.includes(f.id));
    return rows.filter((r) => (!q || (searchText?.(r) ?? '').toLowerCase().includes(q)) && tests.every((f) => f.test(r)));
  }, [rows, query, active, filters, searchText]);

  const pages = pageSize > 0 ? Math.max(1, Math.ceil(filtered.length / pageSize)) : 1;
  const current = Math.min(page, pages);
  const shown = pageSize > 0 ? filtered.slice((current - 1) * pageSize, current * pageSize) : filtered;
  const visible = columns.filter((c, i) => i === 0 || !hidden.includes(c.key));
  const narrowed = query !== '' || active.length > 0;
  const clear = () => setSel([]);

  const reset = () => {
    setQuery('');
    setActive([]);
    setPage(1);
  };

  return (
    <div className="mn-datatable">
      <Toolbar>
        {searchText && (
          <SearchInput
            size="sm"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            style={{ width: 240 }}
          />
        )}
        {filters?.map((f) => (
          <Chip
            key={f.id}
            size="sm"
            toggle
            active={active.includes(f.id)}
            onActiveChange={(on) => {
              setActive(on ? [...active, f.id] : active.filter((x) => x !== f.id));
              setPage(1);
            }}
          >
            {f.label}
          </Chip>
        ))}
        <span className="mn-spacer" />
        {densitySwitch && (
          <SegmentedControl options={DENSITY} value={density} onChange={(v) => setDensity(v as Density)} iconOnly aria-label="Row density" />
        )}
        {columnManager && (
          <Dropdown align="end" closeOnSelect={false} trigger={<Button size="sm" icon={Columns3}>Columns</Button>}>
            <Menu aria-label="Visible columns">
              {columns.slice(1).filter((c) => c.hideable !== false).map((c) => (
                <MenuItem
                  key={c.key}
                  keepOpen
                  selected={!hidden.includes(c.key)}
                  onClick={() => setHidden(hidden.includes(c.key) ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])}
                >
                  {c.srHeader ?? c.header}
                </MenuItem>
              ))}
            </Menu>
          </Dropdown>
        )}
        {actions}
      </Toolbar>
      {bulkActions && sel.length > 0 && (
        <div className="mn-datatable-bulk">
          <BulkBar count={sel.length} noun="selected" onClear={clear}>
            {bulkActions(sel, clear)}
          </BulkBar>
        </div>
      )}
      <Table
        {...table}
        columns={visible}
        rows={shown}
        density={density}
        wrap="flush"
        selectable={!!bulkActions}
        selected={sel}
        onSelectedChange={setSel}
        empty={
          narrowed ? (
            <div className="u-col u-center u-gap-2">
              <span className="u-muted">No {noun} match these filters.</span>
              <Button size="sm" variant="ghost" onClick={reset}>Clear filters</Button>
            </div>
          ) : (
            empty
          )
        }
      />
      <div className="mn-table-foot">
        <span>
          {filtered.length === rows.length ? `${rows.length} ${noun}` : `${filtered.length} of ${rows.length} ${noun}`}
        </span>
        {pageSize > 0 && pages > 1 && <Pagination page={current} onChange={setPage} pageCount={pages} summary={false} />}
      </div>
    </div>
  );
}
