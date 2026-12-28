/**
 * Businesses, stores and stock, from the API (Phase 3).
 * Answers are turned into the shapes the design's screens already use (StoreRecord, Partner, Inventory),
 * so the pages keep working the same way. Each record also keeps its database id for the next request.
 */
import { api } from '@/api/client';
import type { Inventory, Partner, StockRecord, StoreRecord, StoreStatus } from '@admin/data/types';

/* ------------------------------------------------------------ API shapes */

export interface ApiPartner {
  id: number;
  slug: string;
  name: string;
  kind: string;
  ownerName: string;
  email: string;
  phone: string;
  gst: string | null;
  pan: string | null;
  fssaiNumber: string | null;
  fssaiValidTill: string | null;
  bank: { holder: string | null; last4: string | null; ifsc: string | null };
  commission: number | null;
  login: 'none' | 'invited' | 'active' | 'off';
  storeCount: number;
  createdAt: string;
}

export interface ApiStore {
  id: number;
  slug: string;
  partnerId: number;
  partnerSlug: string;
  name: string;
  address: { building: string; street: string; area: string; landmark: string; pin: string; city: string; state: string };
  pincodes: string[];
  phone: string;
  opensAt: string;
  closesAt: string;
  radiusKm: number;
  etaMinutes: number;
  status: StoreStatus;
  pauseReason: string | null;
  statusBeforeArchive: 'setup' | 'open' | 'paused' | null;
  premises: 'owned' | 'rented' | null;
  createdAt: string;
}

export interface ApiStockRow {
  storeId: number;
  packId: number;
  productId: number;
  productSlug: string;
  packLabel: string;
  stock: number;
  reorderAt: number;
  hidden: boolean;
}

/* ------------------------------------------------------------ to the screens' shapes */

/** "1 kg" → "1-kg": how the admin and website name a pack inside a product (same as web/src/data/catalog.ts). */
export const packKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

export const toPartner = (p: ApiPartner): Partner => ({
  id: p.slug,
  dbId: p.id,
  name: p.name,
  kind: p.kind,
  owner: p.ownerName,
  email: p.email,
  phone: p.phone,
  gst: p.gst ?? '',
  pan: p.pan ?? '',
  fssai: p.fssaiNumber ?? '',
  fssaiTill: p.fssaiValidTill ?? '',
  // Only the last 4 digits ever come back. "•••• 1101" is all a screen can show.
  bank: { holder: p.bank.holder ?? '', account: p.bank.last4 ?? '', ifsc: p.bank.ifsc ?? '' },
  files: {}, // document files come with file storage
  joined: monthYear(p.createdAt),
  status: p.login === 'active' ? 'active' : 'invited',
  login: p.login,
  commission: p.commission ?? undefined,
});

export const toStore = (s: ApiStore): StoreRecord => ({
  id: s.slug,
  dbId: s.id,
  partnerId: s.partnerSlug,
  name: s.name,
  address: s.address,
  pincodes: s.pincodes,
  phone: s.phone,
  opensAt: s.opensAt,
  closesAt: s.closesAt,
  radiusKm: s.radiusKm,
  etaMinutes: s.etaMinutes,
  status: s.status,
  pauseReason: s.pauseReason ?? undefined,
  before: s.statusBeforeArchive ?? undefined,
  premises: s.premises ?? undefined,
});

/** One row → its place in the screens' Inventory: store slug → "product/pack" → record. */
export const toStock = (r: ApiStockRow): StockRecord => ({ packId: r.packId, stock: r.stock, reorderAt: r.reorderAt, hidden: r.hidden });
export const skuOfRow = (r: ApiStockRow) => `${r.productSlug}/${packKey(r.packLabel)}`;

export function toInventory(rows: ApiStockRow[], stores: StoreRecord[]): Inventory {
  const slugOf = new Map(stores.map((s) => [s.dbId, s.id]));
  const out: Inventory = {};
  for (const r of rows) {
    const store = slugOf.get(r.storeId);
    if (!store) continue;
    (out[store] ??= {})[skuOfRow(r)] = toStock(r);
  }
  return out;
}

/* ------------------------------------------------------------ requests */

export interface PartnerBody {
  name: string;
  kind: string;
  ownerName: string;
  email: string;
  phone: string;
  gst: string;
  pan: string;
  fssaiNumber: string;
  fssaiValidTill: string;
  bankHolder: string;
  bankIfsc: string;
  bankAccount: string;
  commission: number | null;
}

export interface StoreBody {
  name: string;
  phone: string;
  address: StoreRecord['address'];
  opensAt: string;
  closesAt: string;
  radiusKm: number;
  etaMinutes: number;
  premises: 'owned' | 'rented';
  pincodes: string[];
}

/** A business as the screens hold it → what the API takes. */
export const partnerBody = (p: Partner): PartnerBody => ({
  name: p.name.trim(), kind: p.kind, ownerName: p.owner.trim(), email: p.email.trim(), phone: p.phone.replace(/\s/g, ''),
  gst: p.gst, pan: p.pan, fssaiNumber: p.fssai, fssaiValidTill: p.fssaiTill,
  bankHolder: p.bank.holder.trim(), bankIfsc: p.bank.ifsc, bankAccount: p.bank.account, commission: p.commission ?? null,
});

export const storeBody = (s: StoreRecord): StoreBody => ({
  name: s.name.trim(), phone: s.phone.trim(), address: { ...s.address, landmark: s.address.landmark ?? '' },
  opensAt: s.opensAt, closesAt: s.closesAt, radiusKm: s.radiusKm, etaMinutes: s.etaMinutes, premises: s.premises ?? 'rented', pincodes: s.pincodes,
});

/** Only the fields that differ, so the activity log and the server checks see just the real change. */
export function changed<T extends object>(next: T, before: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (JSON.stringify(next[key]) !== JSON.stringify(before[key])) out[key] = next[key];
  }
  return out;
}

export const listPartners = () => api<ApiPartner[]>('/admin/partners').then((list) => list.map(toPartner));
export const createPartner = (body: PartnerBody) =>
  api<{ partner: ApiPartner; inviteSent: boolean }>('/admin/partners', { method: 'POST', body }).then((r) => ({ partner: toPartner(r.partner), inviteSent: r.inviteSent }));
export const updatePartner = (dbId: number, body: Partial<PartnerBody>) => api<ApiPartner>(`/admin/partners/${dbId}`, { method: 'PATCH', body }).then(toPartner);
export const sendOwnerLogin = (dbId: number) => api<{ inviteSent: boolean }>(`/admin/partners/${dbId}/login`, { method: 'POST' });

export const listStores = () => api<ApiStore[]>('/admin/stores').then((list) => list.map(toStore));
export const createStore = (partnerDbId: number, body: StoreBody) => api<ApiStore>('/admin/stores', { method: 'POST', body: { partnerId: partnerDbId, ...body } }).then(toStore);
export const updateStore = (dbId: number, body: Partial<StoreBody>) => api<ApiStore>(`/admin/stores/${dbId}`, { method: 'PATCH', body }).then(toStore);
export type StoreAction = 'open' | 'pause' | 'archive' | 'restore';
export const setStoreStatus = (dbId: number, action: StoreAction, reason?: string) =>
  api<ApiStore>(`/admin/stores/${dbId}/status`, { method: 'POST', body: { action, reason } }).then(toStore);

export const listStock = () => api<ApiStockRow[]>('/admin/stock');
export type StockChangeKind = 'receive' | 'remove' | 'count';
export const changeStock = (storeDbId: number, packId: number, body: { change?: { kind: StockChangeKind; amount: number; reason?: string }; reorderAt?: number; undo?: boolean }) =>
  api<ApiStockRow>(`/admin/stock/${storeDbId}/${packId}`, { method: 'PATCH', body });
/** The same kind of change for many items. All of them are saved, or none. */
export const changeStockOfMany = (body: { kind: StockChangeKind; reason?: string; items: { storeId: number; packId: number; amount: number }[]; undo?: boolean }) =>
  api<ApiStockRow[]>('/admin/stock/bulk', { method: 'POST', body });
export const hideStock = (storeDbId: number, packIds: number[], hidden: boolean) =>
  api<{ changed: number }>('/admin/stock/hide', { method: 'POST', body: { storeId: storeDbId, packIds, hidden } });
