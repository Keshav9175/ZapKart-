import { useCallback, useEffect, useState } from 'react';
import { Minus, PackagePlus, Pencil } from 'lucide-react';
import { Alert, Button, cx, Field, Modal, NumberStepper, ProductImage, RadioGroup, plural, SegmentedControl, Status, useToast, type Pack } from '@/zapkart';
import { stockInfo, stockLevel } from '@admin/data/rules';
import type { CatalogProduct, StockRecord } from '@admin/data/types';
import { changeStock, changeStockOfMany, listStock, toInventory, toStock, type StockChangeKind } from '@admin/api/stores';
import { useFailure } from '@admin/api/access';
import { useAdmin } from '@admin/state/AdminData';

/** Photo, name and one quiet line. The same cell in every list. */
export function ProductCell({ product, meta, size = 'md' }: { product: CatalogProduct; meta?: React.ReactNode; size?: 'md' | 'lg' }) {
  const { categories } = useAdmin();
  const category = categories.find((c) => c.id === product.categoryId);
  const fallback = category?.icon ?? PackagePlus;
  return (
    <span className={cx('adm-product', size === 'lg' && 'adm-product--lg')}>
      <ProductImage src={product.image} alt="" tint={category?.tint ?? 'oat'} fallbackIcon={fallback} />
      <span className="adm-product-text"><strong>{product.name}</strong>{meta != null && <span>{meta}</span>}</span>
    </span>
  );
}

export function StockTag({ record }: { record: StockRecord }) {
  const info = stockInfo[stockLevel(record)];
  return <Status tone={info.tone}>{info.label}</Status>;
}

/** Units left, with a bar that shows how close it is to the refill point. */
export function StockLevel({ record }: { record: StockRecord }) {
  const level = stockLevel(record);
  const full = Math.max(record.reorderAt * 4, record.stock, 1);
  return (
    <span className="adm-stock">
      <span className="u-num">{record.stock}</span>
      <span className="adm-stock-bar" aria-hidden><i className={`is-${level}`} style={{ width: `${Math.max(record.stock ? 6 : 0, Math.min(100, (record.stock / full) * 100))}%` }} /><b style={{ left: `${(record.reorderAt / full) * 100}%` }} /></span>
    </span>
  );
}

export interface StockTarget {
  storeId: string;
  product: CatalogProduct;
  pack: Pack;
}

type Mode = 'receive' | 'remove' | 'count';
const modes = [
  { value: 'receive', label: 'Received', icon: PackagePlus },
  { value: 'remove', label: 'Remove', icon: Minus },
  { value: 'count', label: 'Set count', icon: Pencil },
];
const removeReasons = ['Damaged', 'Expired', 'Missing'];
/** The number a form starts with: fill the shelf up, take one off, or the count as it is. */
const startAmount = (mode: Mode, record: StockRecord) => (mode === 'receive' ? Math.max(record.reorderAt * 4 - record.stock, 1) : mode === 'remove' ? Math.min(1, record.stock) : record.stock);
/** Stock before a change, worked out from the server's answer: the count on this screen can be a little old. */
const stockBefore = (mode: Mode, amount: number, now: number, shown: number) => (mode === 'receive' ? now - amount : mode === 'remove' ? now + amount : shown);

/** Receive a delivery, take damaged items off, or correct the count. */
export function StockDialog({ target, onClose }: { target: StockTarget | null; onClose: () => void }) {
  if (!target) return null;
  return <StockForm key={`${target.storeId}${target.product.id}${target.pack.id}`} target={target} onClose={onClose} />;
}

function StockForm({ target: { storeId, product, pack }, onClose }: { target: StockTarget; onClose: () => void }) {
  const { inventory, putStock, stores } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const store = stores.find((s) => s.id === storeId);
  const sku = `${product.id}/${pack.id}`;
  const record = inventory[storeId][sku];
  const [mode, setMode] = useState<Mode>('receive');
  const [amount, setAmount] = useState(startAmount(mode, record));
  const [reason, setReason] = useState('Damaged');
  const [reorder, setReorder] = useState(record.reorderAt);
  const next = mode === 'receive' ? record.stock + amount : mode === 'remove' ? record.stock - amount : amount;
  const error = mode === 'remove' && amount > record.stock ? `Only ${record.stock} on the shelf.` : undefined;

  const pick = (m: Mode) => { setMode(m); setAmount(startAmount(m, record)); };
  // The server does the maths (and refuses a removal bigger than the shelf), then sends the row back.
  const save = async () => {
    if (error || saving || !store?.dbId || record.packId == null) return;
    const name = `${product.name}, ${pack.label}`;
    const change = next !== record.stock ? { kind: mode as StockChangeKind, amount, reason: mode === 'remove' ? reason : undefined } : undefined;
    const reorderAt = reorder !== record.reorderAt ? reorder : undefined;
    if (!change && reorderAt === undefined) { onClose(); return; }
    setSaving(true); setProblem('');
    try {
      const row = await changeStock(store.dbId, record.packId, { change, reorderAt });
      putStock(storeId, sku, toStock(row));
      const undo = async () => {
        try { putStock(storeId, sku, toStock(await changeStock(store.dbId!, record.packId!, { change: { kind: 'count', amount: stockBefore(mode, amount, row.stock, record.stock) }, undo: true }))); }
        catch (e) { const m = failed(e); if (m) toast({ title: 'Couldn’t undo', text: m, tone: 'danger' }); }
      };
      toast({ title: 'Stock updated', text: `${name}: ${row.stock} left`, ...(change ? { action: 'Undo', onAction: () => void undo() } : {}) });
      onClose();
    } catch (e) {
      setProblem(failed(e));
      setSaving(false);
    }
  };

  return (
    <Modal
      open onClose={onClose} title="Update stock" description={`${store?.name} store`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void save()} disabled={!!error} loading={saving}>Save stock</Button></>}
    >
      <ProductCell size="lg" product={product} meta={`${pack.label} · ${record.stock} on the shelf now`} />
      <SegmentedControl className="adm-seg-full" aria-label="What happened" options={modes} value={mode} onChange={(v) => pick(v as Mode)} />
      <div className="mn-form-grid">
        <Field label={mode === 'receive' ? 'Units received' : mode === 'remove' ? 'Units to remove' : 'Units on the shelf'} error={error}>
          <NumberStepper value={amount} onChange={setAmount} min={mode === 'count' ? 0 : 1} max={999} unitLabel="units" />
        </Field>
        <Field label="Tell me when stock falls to" hint="The product then shows as low.">
          <NumberStepper value={reorder} onChange={setReorder} min={0} max={200} unitLabel="alert level" />
        </Field>
        {mode === 'remove' && (
          <Field label="Why" group full><RadioGroup direction="horizontal" value={reason} onChange={setReason} options={removeReasons.map((r) => ({ value: r, label: r }))} /></Field>
        )}
      </div>
      {problem && <Alert tone="danger">{problem}</Alert>}
      {!error && <p className="adm-result" role="status">New stock: <strong className="u-num">{next}</strong></p>}
    </Modal>
  );
}

/** The API takes this many items in one go. */
const MOST_ITEMS = 500;

/** The same as "Update stock", for many items: every item keeps its own number, and one number can be put on all of them. */
export function BulkStockDialog({ targets, onClose, onSaved }: { targets: StockTarget[] | null; onClose: () => void; onSaved: () => void }) {
  if (!targets?.length) return null;
  return <BulkStockForm targets={targets} onClose={onClose} onSaved={onSaved} />;
}

const keyOf = (t: StockTarget) => `${t.storeId}|${t.product.id}/${t.pack.id}`;

function BulkStockForm({ targets, onClose, onSaved }: { targets: StockTarget[]; onClose: () => void; onSaved: () => void }) {
  const { inventory, putStock, replaceInventory, stores } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [mode, setMode] = useState<Mode>('receive');
  const [reason, setReason] = useState('Damaged');
  const [same, setSame] = useState(10);
  // Orders and colleagues change the shelf too: look at the newest numbers when this opens, and when the server says no
  const refresh = useCallback(() => listStock().then((list) => replaceInventory(toInventory(list, stores)), () => { /* keep what is shown: the server checks again on save */ }), [replaceInventory, stores]);
  useEffect(() => { void refresh(); }, []); // once, when it opens
  const rows = targets.flatMap((t) => {
    const store = stores.find((s) => s.id === t.storeId);
    const sku = `${t.product.id}/${t.pack.id}`;
    const record = inventory[t.storeId]?.[sku];
    return store?.dbId && record?.packId != null ? [{ ...t, key: keyOf(t), sku, record, packId: record.packId, storeDbId: store.dbId, storeName: store.name }] : [];
  });
  type Line = (typeof rows)[number];
  // Set count starts empty: an item nobody touched follows the shelf, so saving can't put an old count back
  const startAll = (m: Mode): Record<string, number> => (m === 'count' ? {} : Object.fromEntries(rows.map((r) => [r.key, startAmount(m, r.record)])));
  const [amounts, setAmounts] = useState(() => startAll('receive'));
  const most = (r: Line) => (mode === 'remove' ? r.record.stock : 999);
  // Stock can go down while this is open (an order, a colleague): never offer to remove more than is there
  const amountOf = (r: Line) => (mode === 'remove' ? Math.min(amounts[r.key] ?? 0, r.record.stock) : amounts[r.key] ?? (mode === 'count' ? r.record.stock : 0));
  const nextOf = (r: Line) => (mode === 'receive' ? r.record.stock + amountOf(r) : mode === 'remove' ? r.record.stock - amountOf(r) : amountOf(r));
  const changing = rows.filter((r) => nextOf(r) !== r.record.stock);
  const oneStore = new Set(rows.map((r) => r.storeId)).size === 1;
  const tooMany = changing.length > MOST_ITEMS;

  const pick = (m: Mode) => { setMode(m); setAmounts(startAll(m)); setSame(m === 'remove' ? 1 : 10); setProblem(''); };
  const useForAll = () => setAmounts(Object.fromEntries(rows.map((r) => [r.key, Math.min(same, most(r))])));

  const put = (saved: Awaited<ReturnType<typeof changeStockOfMany>>, lines: Line[]) => {
    const line = new Map(lines.map((r) => [`${r.storeDbId}/${r.packId}`, r]));
    saved.forEach((row) => { const r = line.get(`${row.storeId}/${row.packId}`); if (r) putStock(r.storeId, r.sku, toStock(row)); });
  };
  const save = async () => {
    if (saving || !changing.length || tooMany) return;
    const lines = changing.map((r) => ({ ...r, amount: amountOf(r) }));
    const send = (kind: StockChangeKind, list: { storeId: number; packId: number; amount: number }[], more?: { reason?: string; undo?: boolean }) => changeStockOfMany({ kind, items: list, ...more });
    setSaving(true); setProblem('');
    try {
      const saved = await send(mode, lines.map((r) => ({ storeId: r.storeDbId, packId: r.packId, amount: r.amount })), { reason: mode === 'remove' ? reason : undefined });
      put(saved, lines);
      const now = new Map(saved.map((row) => [`${row.storeId}/${row.packId}`, row.stock]));
      const undo = async () => {
        try {
          put(await send('count', lines.map((r) => ({ storeId: r.storeDbId, packId: r.packId, amount: stockBefore(mode, r.amount, now.get(`${r.storeDbId}/${r.packId}`) ?? r.record.stock, r.record.stock) })), { undo: true }), lines);
        } catch (e) { const m = failed(e); if (m) toast({ title: 'Couldn’t undo', text: m, tone: 'danger' }); }
      };
      toast({ title: 'Stock updated', text: `${plural(lines.length, 'item')} changed`, action: 'Undo', onAction: () => void undo() });
      onSaved();
    } catch (e) {
      setProblem(failed(e));
      await refresh();
      setSaving(false);
    }
  };

  const allLabel = mode === 'receive' ? 'Same number received for all' : mode === 'remove' ? 'Same number to remove for all' : 'Same count for all';
  return (
    <Modal
      open onClose={onClose} size="lg" dismissible={false} title={`Update stock of ${plural(rows.length, 'item')}`} description={oneStore ? `${rows[0]?.storeName} store` : 'More than one store'}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={() => void save()} disabled={!changing.length || tooMany} loading={saving}>{changing.length ? `Save ${plural(changing.length, 'item')}` : 'Save stock'}</Button></>}
    >
      <SegmentedControl className="adm-seg-full" aria-label="What happened" options={modes} value={mode} onChange={(v) => pick(v as Mode)} />
      <div className="adm-bulk-top">
        <Field label={allLabel}>
          <span className="u-row"><NumberStepper value={same} onChange={setSame} min={mode === 'count' ? 0 : 1} max={999} unitLabel="for all" /><Button onClick={useForAll}>Use for all</Button></span>
        </Field>
        {mode === 'remove' && <Field label="Why" group><RadioGroup direction="horizontal" value={reason} onChange={setReason} options={removeReasons.map((r) => ({ value: r, label: r }))} /></Field>}
      </div>
      <ul className="adm-pick adm-bulk-stock" aria-label="Items">
        {rows.map((r) => (
          <li key={r.key}>
            <ProductCell product={r.product} meta={[r.pack.label, ...(oneStore ? [] : [r.storeName]), `${r.record.stock}\u00a0now`].join(' · ')} />
            <NumberStepper aria-label={`${r.product.name}, ${r.pack.label}${oneStore ? '' : `, ${r.storeName}`}`} value={amountOf(r)} onChange={(n) => setAmounts((a) => ({ ...a, [r.key]: n }))} min={0} max={most(r)} disabled={most(r) === 0} unitLabel={r.product.name} />
            <span className="adm-bulk-next">New: <strong className="u-num">{nextOf(r)}</strong></span>
          </li>
        ))}
      </ul>
      {tooMany && <Alert tone="danger">{`Choose ${MOST_ITEMS} items or fewer at a time.`}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
    </Modal>
  );
}
