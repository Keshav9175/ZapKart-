/**
 * What ZapKart pays each owner, once a week. Items sold, minus item refunds, minus commission, plus or minus adjustments.
 * Fees and coupons are ZapKart's own business, so a store always gets the full item price.
 */
import { rupees, type BadgeProps } from '@/zapkart';
import { dayOf, HOUR, MINUTE, START } from './clock';
import { initialPartners } from './partners';
import { past } from './seed';
import { initialStores } from './stores';
import { valueOf } from './support';
import type { CatalogProduct, Order, Partner, PayoutOrder, PayoutRecord, PayoutRefund, PayoutTotals, PlatformSettings, StoreRecord } from './types';

export type PayoutStatus = 'week' | 'due' | 'overdue' | 'hold' | 'paid' | 'none';

export interface Payout extends PayoutRecord, PayoutTotals {
  partner: Partner;
  status: PayoutStatus;
  /** Wednesday after the week. */
  due: number;
  /** Never below zero. */
  toPay: number;
}

/** Monday of that week, at midnight. */
export const weekOf = (at: number) => { const d = new Date(at); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const addDays = (at: number, days: number) => { const d = new Date(at); d.setDate(d.getDate() + days); return d.getTime(); };
export const dueOf = (week: number) => addDays(week, 9);
export const weekText = (week: number) => `${dayOf(week)} – ${dayOf(addDays(week, 6))}`;
export const weekOver = (week: number, now: number) => addDays(week, 7) <= now;

export const payoutStatusInfo: Record<PayoutStatus, { label: string; tone: BadgeProps['tone'] }> = {
  week: { label: 'This week', tone: 'neutral' },
  due: { label: 'To pay', tone: 'primary' },
  overdue: { label: 'Overdue', tone: 'danger' },
  hold: { label: 'On hold', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  none: { label: 'Nothing to pay', tone: 'neutral' },
};

/** "−₹544", with a real minus sign. */
export const money = (n: number) => (n < 0 ? `−${rupees(-n)}` : rupees(n || 0));
export const signed = (n: number) => (n > 0 ? `+${rupees(n)}` : money(n));

/** What has to be filled in before money can be sent. */
export const bankMissing = (p: Partner) => [!p.bank.holder && 'name on the account', !p.bank.account && 'account number', !p.bank.ifsc && 'IFSC', !p.files.cheque && 'cancelled cheque'].filter((x): x is string => !!x);

export const rateOf = (p: Partner, s: PlatformSettings) => p.commission ?? s.commission;

interface Sold extends PayoutOrder { refunds: { at: number; items: number }[] }

/** Delivered orders with the full price of their items. Cancelled orders and free replacements are left out. */
function soldOrders(orders: Order[], products: CatalogProduct[]): Sold[] {
  const here = new Set(orders.map((o) => o.id));
  const list: Sold[] = [];
  for (const o of orders) {
    if (o.status !== 'delivered' || o.replaces) continue;
    const done = o.events.find((e) => e.label === 'Delivered')?.at ?? o.placedAt;
    list.push({ id: o.id, storeId: o.storeId, deliveredAt: done, items: valueOf(o.lines, products), refunds: (o.fixes ?? []).filter((f) => f.kind === 'refund' && f.state === 'done').map((f) => ({ at: f.decidedAt ?? f.askedAt, items: f.items ?? valueOf(f.lines, products) })) });
  }
  for (const o of past.orders) if (!here.has(o.id)) list.push({ id: o.id, storeId: o.storeId, deliveredAt: o.deliveredAt, items: o.items, refunds: o.fix ? [{ at: o.fix.askedAt, items: o.fix.items ?? 0 }] : [] });
  return list;
}

interface Source { records: PayoutRecord[]; orders: Order[]; products: CatalogProduct[]; partners: Partner[]; stores: StoreRecord[]; settings: PlatformSettings; now: number }

/** Every payout with its numbers, newest week first. Paid ones keep the numbers they were paid with. */
export function buildPayouts({ records, orders, products, partners, stores, settings, now }: Source): Payout[] {
  const ownerOf = new Map(stores.map((s) => [s.id, s.partnerId]));
  const at = new Map(records.map((r) => [`${r.partnerId}:${r.week}`, r]));
  const sold = new Map<string, PayoutOrder[]>();
  const back = new Map<string, PayoutRefund[]>();
  const push = <T,>(map: Map<string, T[]>, key: string, item: T) => { const l = map.get(key); if (l) l.push(item); else map.set(key, [item]); };

  for (const o of soldOrders(orders, products)) {
    const owner = ownerOf.get(o.storeId);
    const week = weekOf(o.deliveredAt);
    push(sold, `${owner}:${week}`, o);
    for (const f of o.refunds) {
      // Already paid when the refund was made: it comes off the next one
      let home = week;
      for (let r = at.get(`${owner}:${home}`); r?.paid && r.paid.at < f.at; r = at.get(`${owner}:${home}`)) home = addDays(home, 7);
      push(back, `${owner}:${home}`, { orderId: o.id, storeId: o.storeId, at: f.at, items: f.items, late: home !== week || undefined });
    }
  }

  const out: Payout[] = [];
  for (const partner of partners) {
    const mine = stores.filter((s) => s.partnerId === partner.id);
    // Below zero: nothing is paid, and the next open week starts with it
    let debt = 0;
    for (const r of records.filter((x) => x.partnerId === partner.id).sort((a, b) => a.week - b.week)) {
      const key = `${partner.id}:${r.week}`;
      let t = r.paid?.totals;
      if (t) debt -= t.carried;
      else {
        const rate = rateOf(partner, settings);
        const list = (sold.get(key) ?? []).sort((a, b) => b.deliveredAt - a.deliveredAt);
        const refundList = (back.get(key) ?? []).sort((a, b) => b.at - a.at);
        const perStore = mine.map((s) => {
          const o = list.filter((x) => x.storeId === s.id);
          const sum = o.reduce((n, x) => n + x.items, 0);
          const refunds = refundList.filter((x) => x.storeId === s.id).reduce((n, x) => n + x.items, 0);
          const commission = Math.round(((sum - refunds) * rate) / 100);
          return { storeId: s.id, orders: o.length, sold: sum, refunds, commission, amount: sum - refunds - commission };
        });
        const add = (k: 'sold' | 'refunds' | 'commission' | 'amount') => perStore.reduce((n, s) => n + s[k], 0);
        const adjusted = r.adjustments.reduce((n, a) => n + a.amount, 0);
        t = { rate, stores: perStore, sold: add('sold'), refunds: add('refunds'), commission: add('commission'), adjusted, carried: debt, amount: add('amount') + adjusted + debt, orders: list, refundList };
        debt = Math.min(0, t.amount);
      }
      const due = dueOf(r.week);
      const status: PayoutStatus = r.paid ? 'paid' : !weekOver(r.week, now) ? 'week' : r.hold ? 'hold' : t.amount <= 0 ? 'none' : now >= addDays(due, 1) ? 'overdue' : 'due';
      out.push({ ...r, ...t, partner, status, due, toPay: Math.max(0, t.amount) });
    }
  }
  return out.sort((a, b) => b.week - a.week || a.partner.name.localeCompare(b.partner.name));
}

/* ------------------------------------------------------------ Sample data */

const NEHA = 'Neha Kulkarni';

/** Four finished weeks and the one running now. */
export function seedPayouts(products: CatalogProduct[], settings: PlatformSettings): PayoutRecord[] {
  const records: PayoutRecord[] = [];
  const first = addDays(weekOf(START), -28);
  const owners = ['fresh-basket', 'rao-daily', 'southside'];
  const made = (r: PayoutRecord, minutes = 0) => r.events.push({ label: 'Payout made', at: addDays(r.week, 7) + HOUR + minutes * MINUTE, by: 'ZapKart' });
  for (let w = 0; w < 5; w++) {
    const week = addDays(first, w * 7);
    owners.forEach((partnerId, i) => {
      const r: PayoutRecord = { id: `PO-${1001 + w * owners.length + i}`, partnerId, week, adjustments: [], events: [] };
      records.push(r);
      if (w < 4) made(r);
      const adjust = (amount: number, reason: string, at: number) => { r.adjustments.push({ id: `${r.id}-1`, amount, reason, by: NEHA, at }); r.events.push({ label: `Adjustment ${signed(amount)}: ${reason}`, at, by: NEHA }); };
      if (w === 2 && partnerId === 'fresh-basket') adjust(1850, 'Delivery bags the store bought for us', addDays(week, 8) + 12 * HOUR);
      if (w === 3 && partnerId === 'fresh-basket') adjust(-2400, 'Freezer repair ZapKart paid for', addDays(week, 8) + 11 * HOUR + 6 * MINUTE);
      if (w === 2 && partnerId === 'rao-daily') {
        r.hold = { reason: 'Owner asked to change the bank account', by: NEHA, at: addDays(week, 8) + 11 * HOUR };
        r.events.push({ label: `Put on hold: ${r.hold.reason}`, at: r.hold.at, by: NEHA });
      }
      const paid = w < 2 || (w === 2 && partnerId === 'fresh-basket');
      if (!paid) return;
      const paidAt = dueOf(week) + (10 + i) * HOUR + 12 * MINUTE;
      // Rao Daily Needs paid the usual 15% in the first week. Their own rate came later
      const partners = initialPartners.map((p) => (w === 0 ? { ...p, commission: undefined } : p));
      const now = buildPayouts({ records, orders: [], products, partners, stores: initialStores, settings, now: paidAt }).find((p) => p.id === r.id)!;
      if (now.amount <= 0) return;
      const { rate, stores, sold, refunds, commission, adjusted, carried, amount, orders, refundList } = now;
      const d = new Date(paidAt);
      r.paid = { on: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, ref: `ZKNEFT${26330 + w * 7}${String(4107 + i * 283)}`, by: NEHA, at: paidAt, totals: { rate, stores, sold, refunds, commission, adjusted, carried, amount, orders, refundList } };
      r.events.push({ label: `Paid ${money(amount)}`, at: paidAt, by: NEHA });
    });
  }
  return records;
}
