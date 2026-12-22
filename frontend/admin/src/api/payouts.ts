/**
 * Payouts and reports, from the API (Phase 8). The server counts every number; this file only turns
 * its answers into the shapes the design's screens already use. Money comes in paise and becomes rupees,
 * India days ('2026-12-21') become local midnights.
 */
import { api } from '@/api/client';
import type { Payout, PayoutStatus } from '@admin/data/payouts';
import type { Partner } from '@admin/data/types';

/* ------------------------------------------------------------ API shapes */

export interface ApiPayout {
  id: string;
  partner: { id: string; name: string; commission: number | null; bank: { holder: string | null; last4: string | null; ifsc: string | null } };
  weekStart: string;
  due: string;
  status: PayoutStatus;
  rate: number;
  stores: { storeId: string; orders: number; sold: number; refunds: number; commission: number; amount: number }[];
  sold: number; refunds: number; commission: number; adjusted: number; carried: number; amount: number; toPay: number;
  orders: { id: string; storeId: string; deliveredAt: string; items: number }[];
  refundList: { orderId: string; storeId: string; at: string; items: number; late: boolean }[];
  adjustments: { id: number; amount: number; reason: string; by: string; at: string }[];
  hold: { reason: string; by: string; at: string } | null;
  paid: { on: string; reference: string; by: string; at: string } | null;
  events: { label: string; by: string; at: string }[];
}

/* ------------------------------------------------------------ Converters */

const rupees = (paise: number) => paise / 100;
const time = (iso: string) => new Date(iso).getTime();
/** '2026-12-21' → that day's local midnight, as the screens count weeks. */
export const dayMs = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
export const payoutDbId = (id: string) => Number(id.replace(/\D/g, ''));

/** The business from the loaded list (full details), or the summary the payout carries. */
function partnerOf(p: ApiPayout['partner'], partners: Partner[]): Partner {
  return partners.find((x) => x.id === p.id) ?? {
    id: p.id, name: p.name, kind: '', owner: '', email: '', phone: '', gst: '', pan: '', fssai: '', fssaiTill: '', files: {}, joined: '', status: 'active',
    bank: { holder: p.bank.holder ?? '', account: p.bank.last4 ?? '', ifsc: p.bank.ifsc ?? '' }, commission: p.commission ?? undefined,
  };
}

export function toPayout(p: ApiPayout, partners: Partner[]): Payout {
  const totals = {
    rate: p.rate,
    stores: p.stores.map((s) => ({ ...s, sold: rupees(s.sold), refunds: rupees(s.refunds), commission: rupees(s.commission), amount: rupees(s.amount) })),
    sold: rupees(p.sold), refunds: rupees(p.refunds), commission: rupees(p.commission), adjusted: rupees(p.adjusted), carried: rupees(p.carried), amount: rupees(p.amount),
    orders: p.orders.map((o) => ({ id: o.id, storeId: o.storeId, deliveredAt: time(o.deliveredAt), items: rupees(o.items) })),
    refundList: p.refundList.map((r) => ({ orderId: r.orderId, storeId: r.storeId, at: time(r.at), items: rupees(r.items), late: r.late || undefined })),
  };
  const partner = partnerOf(p.partner, partners);
  return {
    ...totals,
    id: p.id, partnerId: partner.id, partner, week: dayMs(p.weekStart), due: dayMs(p.due), status: p.status, toPay: rupees(p.toPay),
    adjustments: p.adjustments.map((a) => ({ id: String(a.id), amount: rupees(a.amount), reason: a.reason, by: a.by, at: time(a.at) })),
    hold: p.hold ? { reason: p.hold.reason, by: p.hold.by, at: time(p.hold.at) } : undefined,
    paid: p.paid ? { on: p.paid.on, ref: p.paid.reference, by: p.paid.by, at: time(p.paid.at) } : undefined,
    events: p.events.map((e) => ({ label: e.label, by: e.by, at: time(e.at) })),
  };
}

/* ------------------------------------------------------------ Calls */

const path = (id: string) => `/admin/payouts/${payoutDbId(id)}`;
const paise = (rupee: number) => Math.round(rupee * 100);

/** Without each payout's orders, refunds and history: getPayout has them. */
export const listPayouts = async () => (await api<{ payouts: ApiPayout[] }>('/admin/payouts')).payouts;
export const getPayout = (id: string) => api<ApiPayout>(path(id));
/** on: 'YYYY-MM-DD', the day the bank sent it. */
export const payPayout = (id: string, on: string, reference: string) => api<ApiPayout>(`${path(id)}/pay`, { method: 'POST', body: { paidOn: on, reference } });
export const holdPayout = (id: string, reason: string) => api<ApiPayout>(`${path(id)}/hold`, { method: 'POST', body: { reason } });
export const releasePayout = (id: string) => api<ApiPayout>(`${path(id)}/release`, { method: 'POST' });
/** amount in rupees: above zero adds, below zero takes off. */
export const adjustPayout = (id: string, amount: number, reason: string) => api<ApiPayout>(`${path(id)}/adjustments`, { method: 'POST', body: { amount: paise(amount), reason } });
export const removeAdjustment = (id: string, adjustmentId: string) => api<ApiPayout>(`${path(id)}/adjustments/${adjustmentId}`, { method: 'DELETE' });

/* ------------------------------------------------------------ Reports */

/** One store's day. sales in rupees; minutes null when nothing was delivered. */
export interface DayTotal { at: number; orders: number; sales: number; cancelled: number; minutes: number | null }

/** The last `days` full days per store (store slug → days, oldest first). */
export async function getDailyReport(days = 60): Promise<Record<string, DayTotal[]>> {
  const r = await api<{ days: string[]; stores: { storeId: string; days: Omit<DayTotal, 'at'>[] }[] }>(`/admin/reports/daily?days=${days}`);
  return Object.fromEntries(r.stores.map((s) => [s.storeId, s.days.map((d, i) => ({ ...d, at: dayMs(r.days[i]), sales: rupees(d.sales) }))]));
}

/** Same weekday last week, up to this time of day, per store. sales in rupees. */
export async function getLastWeek(): Promise<Record<string, Omit<DayTotal, 'at'>>> {
  const r = await api<{ stores: ({ storeId: string } & Omit<DayTotal, 'at'>)[] }>('/admin/reports/last-week');
  return Object.fromEntries(r.stores.map(({ storeId, ...d }) => [storeId, { ...d, sales: rupees(d.sales) }]));
}
