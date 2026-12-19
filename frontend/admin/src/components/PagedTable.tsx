import { useState } from 'react';
import { Pagination, Table, type TableColumn } from '@/zapkart';
import { State, type StateProps } from './States';

export interface PagedTableProps<T> {
  /** Read by screen readers. */
  caption: string;
  rows: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string;
  empty: StateProps;
  size?: number;
}

/** A long list inside a card, ten rows at a time. For a whole page of rows use ResourceTable. */
export function PagedTable<T>({ caption, rows, columns, rowKey, empty, size = 10 }: PagedTableProps<T>) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  if (rows.length === 0) return <State {...empty} />;
  return (
    <>
      <Table caption={caption} wrap="flush" rows={rows.slice((current - 1) * size, current * size)} rowKey={rowKey} columns={columns} />
      {pages > 1 && <div className="adm-paged-foot"><Pagination page={current} onChange={setPage} total={rows.length} pageSize={size} /></div>}
    </>
  );
}
