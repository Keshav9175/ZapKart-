import { useState } from 'react';
import { Minus, PackagePlus, Pencil } from 'lucide-react';
import { Alert, Button, cx, Field, Modal, NumberStepper, ProductImage, RadioGroup, SegmentedControl, Status, useToast, type Pack } from '@/zapkart';
import { stockInfo, stockLevel } from '@admin/data/rules';
import type { CatalogProduct, StockRecord } from '@admin/data/types';
import { changeStock, toStock, type StockChangeKind } from '@admin/api/stores';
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
  const [amount, setAmount] = useState(mode === 'receive' ? Math.max(record.reorderAt * 4 - record.stock, 1) : 1);
  const [reason, setReason] = useState('Damaged');
  const [reorder, setReorder] = useState(record.reorderAt);
  const next = mode === 'receive' ? record.stock + amount : mode === 'remove' ? record.stock - amount : amount;
  const error = mode === 'remove' && amount > record.stock ? `Only ${record.stock} on the shelf.` : undefined;

  const pick = (m: Mode) => { setMode(m); setAmount(m === 'count' ? record.stock : m === 'remove' ? Math.min(1, record.stock) : Math.max(record.reorderAt * 4 - record.stock, 1)); };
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
        try { putStock(storeId, sku, toStock(await changeStock(store.dbId!, record.packId!, { change: { kind: 'count', amount: record.stock }, undo: true }))); }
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
