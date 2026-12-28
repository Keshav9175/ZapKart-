import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Eye, EyeOff, PackagePlus, Pencil } from 'lucide-react';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { Button, MenuItem, plural, SegmentedControl, Tabs, useToast } from '@/zapkart';
import { ResourceTable, type ResourceColumn } from '@admin/components/ResourceTable';
import { RowMenu } from '@admin/components/RowMenu';
import { Screen } from '@admin/components/Screen';
import { BulkStockDialog, ProductCell, StockDialog, StockLevel, StockTag, type StockTarget } from '@admin/components/Stock';
import { isRunning, stockLevel } from '@admin/data/rules';
import type { StockRecord } from '@admin/data/types';
import { hideStock } from '@admin/api/stores';
import { useFailure } from '@admin/api/access';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

interface Row extends StockTarget { key: string; sku: string; record: StockRecord }

/** Gives back the same row while nothing in it changed, so the table can leave it alone. */
const known = new WeakMap<StockRecord, Row>();
const rowOf = (row: Row) => {
  const before = known.get(row.record);
  if (before && before.product === row.product && before.pack === row.pack) return before;
  known.set(row.record, row);
  return row;
};

export default function Inventory() {
  const { inventory, products, categories, stores, putHidden } = useAdmin();
  const { shownStores, can } = useSession();
  const failed = useFailure();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const level = params.get('level') ?? 'all';
  const [target, setTarget] = useState<StockTarget | null>(null);
  const [updating, setUpdating] = useState<{ list: Row[]; clear: () => void } | null>(null);
  const [view, setView] = useState('list');
  const [hiding, setHiding] = useState<{ list: Row[]; clear?: () => void } | null>(null);
  const live = shownStores.filter((s) => isRunning(s) || shownStores.length === 1);
  const many = live.length > 1;
  const compare = many && view === 'compare';
  const sellable = products.filter((p) => p.status === 'live');

  const rows: Row[] = live.flatMap((s) => sellable.flatMap((product) => product.packs.flatMap((pack) => {
    const sku = `${product.id}/${pack.id}`;
    const record = inventory[s.id]?.[sku];
    return record ? [rowOf({ key: `${s.id}|${sku}`, sku, storeId: s.id, product, pack, record })] : [];
  })));
  const at = (l: string) => (l === 'all' ? rows : rows.filter((r) => stockLevel(r.record) === l));
  const skusAt = new Set(at(level).map((r) => r.sku));
  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? '';
  // One request per store. Each store's rows change on screen only after the server said yes.
  const hide = async (list: Row[], hidden: boolean) => {
    try {
      for (const s of live) {
        const mine = list.filter((r) => r.storeId === s.id && r.record.packId != null);
        if (!mine.length || !s.dbId) continue;
        await hideStock(s.dbId, mine.map((r) => r.record.packId!), hidden);
        putHidden(s.id, mine.map((r) => r.sku), hidden);
      }
      toast({ title: hidden ? `${plural(list.length, 'item')} hidden from shoppers` : `Shoppers can buy ${plural(list.length, 'item')} again` });
    } catch (e) {
      const message = failed(e);
      if (message) toast({ title: hidden ? 'Couldn’t hide them' : 'Couldn’t show them', text: message, tone: 'danger' });
    }
  };

  const columns: ResourceColumn<Row>[] = [
    { key: 'product', header: 'Product', width: '28%', sortable: true, sortValue: (r) => r.product.name, render: (r) => <ProductCell product={r.product} meta={r.pack.label} /> },
    ...(many ? [{ key: 'store', header: 'Store', sortable: true, sortValue: (r: Row) => storeName(r.storeId), render: (r: Row) => storeName(r.storeId), hide: 'phone' as const }] : []),
    { key: 'category', header: 'Category', hide: 'tablet', render: (r) => <span className="u-muted">{r.product.subcategory}</span> },
    { key: 'left', header: 'On the shelf', className: 'adm-col-num adm-key', sortable: true, sortValue: (r) => r.record.stock, render: (r) => <StockLevel record={r.record} /> },
    { key: 'status', header: 'Status', hide: 'phone', render: (r) => <StockTag record={r.record} /> },
    {
      key: 'act', header: '', srHeader: 'Actions', width: 136, className: 'adm-col-act', render: (r) => (
        <span className="u-row">
          {can('inventory.adjust') && <Button size="sm" aria-label={`Update ${r.product.name}`} onClick={() => setTarget(r)}><Pencil className="adm-only-phone" aria-hidden /><span className="adm-hide-phone">Update</span></Button>}
          {can('inventory.hide') && (
            <RowMenu label={`More for ${r.product.name}`}>
              {r.record.hidden ? <MenuItem icon={Eye} onClick={() => void hide([r], false)}>Show to shoppers</MenuItem> : <MenuItem icon={EyeOff} onClick={() => setHiding({ list: [r] })}>Hide from shoppers</MenuItem>}
            </RowMenu>
          )}
        </span>
      ),
    },
  ];

  const bulk = (pick: (keys: string[]) => Row[]) => (can('inventory.hide') || can('inventory.adjust') ? (keys: string[], clear: () => void) => {
    const list = pick(keys);
    return (
      <>
        {can('inventory.adjust') && <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setUpdating({ list, clear })}>Update</Button>}
        {can('inventory.hide') && <><Button size="sm" variant="ghost" icon={EyeOff} onClick={() => setHiding({ list, clear })}>Hide</Button><Button size="sm" variant="ghost" icon={Eye} onClick={() => { void hide(list, false); clear(); }}>Show</Button></>}
      </>
    );
  } : undefined);
  const search = { placeholder: 'Search products', text: (r: { product: Row['product'] }) => `${r.product.name} ${r.product.brand ?? ''} ${r.product.keywords?.join(' ') ?? ''}` };
  const categoryFilter = { id: 'category', label: 'Category', options: categories.map((c) => ({ value: c.id, label: c.name })), test: (r: { product: Row['product'] }, v: string) => r.product.categoryId === v };
  const empty = level === 'all'
    ? { art: 'empty-shelf', title: 'No stock here yet', text: can('inventory.adjust') ? 'Receive the first delivery to start selling.' : 'Stock shows up after the store receives its first delivery.', actions: can('inventory.adjust') && rows[0] ? <Button variant="primary" icon={PackagePlus} onClick={() => setTarget(rows[0])}>Receive stock</Button> : undefined } as const
    : { art: 'all-done', title: level === 'hidden' ? 'No hidden products' : level === 'out' ? 'Nothing is out of stock' : 'Nothing is running low', text: 'Good work. You can check all stock any time.' } as const;

  return (
    <Screen title="Inventory" needs="inventory.view">
      <div className="adm-tabs-row">
        <Tabs aria-label="Stock level" value={level} onChange={(v) => setParams(v === 'all' ? {} : { level: v }, { replace: true })} items={[['all', 'All'], ['out', 'Out of stock'], ['low', 'Running low'], ['hidden', 'Hidden']].map(([value, label]) => ({ value, label, count: compare ? new Set(at(value).map((r) => r.sku)).size : at(value).length }))} />
        {many && <SegmentedControl aria-label="View" value={view} onChange={setView} options={[{ value: 'list', label: 'List' }, { value: 'compare', label: 'Compare stores' }]} />}
      </div>
      {compare ? (
        <ResourceTable
          view={`compare-${level}`} uses={[inventory, stores, can, many]} wide label="Stock in each store" noun="products" rowKey={(r) => r.key} search={search} filters={[categoryFilter]} empty={empty} bulkActions={bulk((keys) => rows.filter((r) => keys.includes(r.sku)))}
          rows={sellable.flatMap((product) => product.packs.map((pack) => ({ key: `${product.id}/${pack.id}`, product, pack }))).filter((r) => skusAt.has(r.key))}
          columns={[
            { key: 'product', header: 'Product', width: '28%', sortable: true, sortValue: (r) => r.product.name, render: (r) => <ProductCell product={r.product} meta={r.pack.label} />, className: 'adm-col-first' },
            ...live.map((s): ResourceColumn<{ key: string; product: Row['product']; pack: Row['pack'] }> => ({
              key: s.id, header: s.name, numeric: true, sortable: true, sortValue: (r) => inventory[s.id]?.[r.key]?.stock ?? 0,
              render: (r) => { const rec = inventory[s.id]?.[r.key]; return rec && <button type="button" className={`adm-cell is-${stockLevel(rec)}`} disabled={!can('inventory.adjust')} onClick={() => setTarget({ storeId: s.id, product: r.product, pack: r.pack })} aria-label={`${r.product.name} at ${s.name}: ${rec.hidden ? 'hidden' : `${rec.stock} left`}`}>{rec.hidden ? 'Hidden' : rec.stock}</button>; },
            })),
          ]}
        />
      ) : (
        <ResourceTable
          view={level} uses={[products, stores, can, many]} label="Stock" noun="items" rows={at(level)} rowKey={(r) => r.key} columns={columns} search={search} filters={[categoryFilter]} empty={empty} defaultSort={level === 'all' ? undefined : { key: 'left', direction: 'asc' }}
          bulkActions={bulk((keys) => rows.filter((r) => keys.includes(r.key)))}
        />
      )}
      <ConfirmDialog
        open={!!hiding} onClose={() => setHiding(null)} icon={EyeOff} danger={false} cancel="Go back" confirm="Hide from shoppers"
        title={hiding?.list.length === 1 ? `Hide ${hiding.list[0].product.name} ${hiding.list[0].pack.label}?` : `Hide ${plural(hiding?.list.length ?? 0, 'item')}?`}
        text={`Shoppers of ${new Set(hiding?.list.map((r) => r.storeId)).size === 1 ? storeName(hiding?.list[0].storeId ?? '') : 'these stores'} can’t buy ${hiding?.list.length === 1 ? 'it' : 'them'} until you show ${hiding?.list.length === 1 ? 'it' : 'them'} again.`}
        onConfirm={() => { if (hiding) { void hide(hiding.list, true); hiding.clear?.(); } }}
      />
      <StockDialog target={target} onClose={() => setTarget(null)} />
      <BulkStockDialog targets={updating?.list ?? null} onClose={() => setUpdating(null)} onSaved={() => { updating?.clear(); setUpdating(null); }} />
    </Screen>
  );
}
