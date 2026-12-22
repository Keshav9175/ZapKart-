import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import type { StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { addDays, dateText, dayStart, indiaDay, weekOf } from '../common/india-time.js';
import { MYSQL } from '../database/mysql.provider.js';
import { showNumber } from '../orders/orders.schemas.js';
import { SettingsService } from '../settings/settings.service.js';
import { showPayout, type AdjustInput, type PayInput, type PayoutStatus, type PayoutTotals, type PayoutView } from './payouts.schemas.js';
import { rupees } from '../common/money.js';

type Db = Knex | Knex.Transaction;

const signed = (paise: number) => (paise > 0 ? `+${rupees(paise)}` : rupees(paise));

/* ---------------------------------------------------------------- Rows */

interface PartnerRow { id: number; slug: string; name: string; commission: string | null; bank_holder: string | null; bank_account_last4: string | null; bank_ifsc: string | null }
interface StoreRow { id: number; slug: string; partner_id: number }
interface PayoutRow {
  id: number; partner_id: number; week_start: Date | string; status: 'open' | 'held' | 'paid';
  hold_reason: string | null; held_by_name: string | null; held_at: Date | null;
  paid_on: Date | string | null; paid_reference: string | null; paid_by_name: string | null; paid_at: Date | null; totals: PayoutTotals | string | null;
}
interface AdjustmentRow { id: number; payout_id: number; amount: number; reason: string; by_name: string; created_at: Date }
interface SoldRow { id: number; store_id: number; delivered_at: Date; item_total: number }
interface RefundRow { order_id: number; store_id: number; delivered_at: Date; items_value: number; at: Date }

/** A paid week's frozen numbers (MySQL may give the JSON column back as text). */
const totalsOf = (r: PayoutRow | undefined): PayoutTotals | null =>
  !r?.totals ? null : typeof r.totals === 'string' ? (JSON.parse(r.totals) as PayoutTotals) : r.totals;

interface Data { partners: PartnerRow[]; stores: StoreRow[]; rows: PayoutRow[]; adjustments: AdjustmentRow[]; sold: SoldRow[]; refunds: RefundRow[]; rate: number }

/**
 * What ZapKart pays each business once a week: items sold − item refunds − commission ± adjustments.
 * Delivery fees and coupons are ZapKart's own, so a store always gets the full item price.
 * Free replacements and cancelled orders are left out. A week that ends below zero moves the minus to the next week.
 */
@Injectable()
export class PayoutsService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly settings: SettingsService,
    private readonly activity: ActivityService,
  ) {}

  /* ------------------------------------------------------------- Reading */

  /** Businesses this person may see: every one with a store, or (store staff) the owners of their stores. */
  private async partnerIdsFor(viewer: StaffPrincipal): Promise<number[]> {
    const q = this.db('stores').distinct('partner_id');
    if (viewer.role.scope !== 'all') q.whereIn('id', viewer.storeIds.length ? viewer.storeIds : [0]);
    return (await q.pluck<number[]>('partner_id')).map(Number);
  }

  /**
   * Makes sure every week from a business's first delivered order up to this week has a row, so each has a number
   * (PO-1001) and actions have something to point at. INSERT IGNORE: two people opening the page at once is fine.
   */
  private async ensureWeeks(partnerIds: number[]) {
    if (!partnerIds.length) return;
    const now = weekOf(new Date());
    const firsts = await this.db('orders as o').join('stores as s', 's.id', 'o.store_id').whereIn('s.partner_id', partnerIds)
      .where('o.status', 'delivered').whereNotNull('o.delivered_at').groupBy('s.partner_id')
      .select<{ partner_id: number; first: Date }[]>('s.partner_id', this.db.raw('MIN(o.delivered_at) as first'));
    const firstOf = new Map(firsts.map((f) => [Number(f.partner_id), weekOf(new Date(f.first))]));
    const missing: { partner_id: number; week_start: string }[] = [];
    const have = new Set((await this.db('payouts').whereIn('partner_id', partnerIds).select<PayoutRow[]>('partner_id', 'week_start'))
      .map((r) => `${r.partner_id}:${dateText(r.week_start)}`));
    for (const id of partnerIds) {
      // At most a year back: older weeks would have been made when they happened
      let week = firstOf.get(id) ?? now;
      if (week < addDays(now, -364)) week = addDays(now, -364);
      for (; week <= now; week = addDays(week, 7)) if (!have.has(`${id}:${week}`)) missing.push({ partner_id: id, week_start: week });
    }
    if (missing.length) await this.db('payouts').insert(missing).onConflict(['partner_id', 'week_start']).ignore();
  }

  private async load(partnerIds: number[], db: Db = this.db): Promise<Data> {
    const [partners, stores, rows, settings] = await Promise.all([
      db('partners').whereIn('id', partnerIds).select<PartnerRow[]>('id', 'slug', 'name', 'commission', 'bank_holder', 'bank_account_last4', 'bank_ifsc'),
      db('stores').whereIn('partner_id', partnerIds).orderBy('id').select<StoreRow[]>('id', 'slug', 'partner_id'),
      db('payouts').whereIn('partner_id', partnerIds).orderBy('week_start').select<PayoutRow[]>('*'),
      this.settings.get(),
    ]);
    const storeIds = stores.length ? stores.map((s) => s.id) : [0];
    const [adjustments, sold, refunds] = await Promise.all([
      rows.length ? db('payout_adjustments').whereIn('payout_id', rows.map((r) => r.id)).orderBy('id').select<AdjustmentRow[]>('*') : [],
      // Delivered orders, not free replacements
      db('orders').whereIn('store_id', storeIds).where('status', 'delivered').whereNotNull('delivered_at').whereNull('replaces_order_id')
        .select<SoldRow[]>('id', 'store_id', 'delivered_at', 'item_total'),
      // Money refunds on those orders. items_value is the full item price, before the coupon's share
      db('refunds as f').join('orders as o', 'o.id', 'f.order_id').whereIn('o.store_id', storeIds)
        .where('o.status', 'delivered').whereNull('o.replaces_order_id').where('f.kind', 'refund').whereIn('f.state', ['sent', 'done'])
        .select<RefundRow[]>('f.order_id', 'o.store_id', 'o.delivered_at', 'f.items_value', db.raw('COALESCE(f.decided_at, f.asked_at) as at')),
    ]);
    return { partners, stores, rows, adjustments, sold, refunds, rate: settings.commission };
  }

  /** Every payout of these businesses with its numbers, oldest week first per business. Paid ones keep their frozen numbers. */
  private build(data: Data, now = new Date()): PayoutView[] {
    const today = indiaDay(now);
    const thisWeek = weekOf(now);
    const slugOf = new Map(data.stores.map((s) => [Number(s.id), s.slug]));
    const out: PayoutView[] = [];
    for (const partner of data.partners) {
      const pid = Number(partner.id);
      const mine = data.stores.filter((s) => Number(s.partner_id) === pid);
      const ids = new Set(mine.map((s) => Number(s.id)));
      const rows = data.rows.filter((r) => Number(r.partner_id) === pid);
      const byWeek = new Map(rows.map((r) => [dateText(r.week_start), r]));
      const rate = partner.commission === null ? data.rate : Number(partner.commission);

      const orders = new Map<string, PayoutTotals['orders']>();
      const back = new Map<string, PayoutTotals['refundList']>();
      const push = <T,>(map: Map<string, T[]>, key: string, item: T) => { const l = map.get(key); if (l) l.push(item); else map.set(key, [item]); };
      for (const o of data.sold) {
        if (!ids.has(Number(o.store_id))) continue;
        push(orders, weekOf(new Date(o.delivered_at)), { id: showNumber(Number(o.id)), storeId: slugOf.get(Number(o.store_id))!, deliveredAt: new Date(o.delivered_at).toISOString(), items: o.item_total });
      }
      // A paid week keeps only the refunds it was paid with (its frozen list)
      const paidWith = (r: PayoutRow | undefined, refund: PayoutTotals['refundList'][number]) =>
        totalsOf(r)?.refundList.some((x) => x.orderId === refund.orderId && x.at === refund.at && x.items === refund.items) ?? false;
      for (const f of data.refunds) {
        if (!ids.has(Number(f.store_id))) continue;
        const week = weekOf(new Date(f.delivered_at));
        const refund = { orderId: showNumber(Number(f.order_id)), storeId: slugOf.get(Number(f.store_id))!, at: new Date(f.at).toISOString(), items: f.items_value, late: false };
        // Its week was paid without it: it comes off the next week that isn't paid
        let home = week;
        for (let r = byWeek.get(home); r?.status === 'paid' && !paidWith(r, refund) && home < thisWeek; r = byWeek.get(home)) home = addDays(home, 7);
        push(back, home, { ...refund, late: home !== week });
      }

      // Below zero: nothing is paid, and the next week starts with it
      let debt = 0;
      for (const r of rows) {
        const week = dateText(r.week_start);
        const adjustments = data.adjustments.filter((a) => Number(a.payout_id) === Number(r.id));
        let t: PayoutTotals;
        if (r.status === 'paid' && r.totals) {
          t = totalsOf(r)!;
          debt -= t.carried; // the paid week took the minus it carried
        } else {
          const list = (orders.get(week) ?? []).sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt));
          const refundList = (back.get(week) ?? []).sort((a, b) => b.at.localeCompare(a.at));
          const stores = mine.map((s) => {
            const o = list.filter((x) => x.storeId === s.slug);
            const sold = o.reduce((n, x) => n + x.items, 0);
            const refunds = refundList.filter((x) => x.storeId === s.slug).reduce((n, x) => n + x.items, 0);
            const commission = Math.round(((sold - refunds) * rate) / 100);
            return { storeId: s.slug, orders: o.length, sold, refunds, commission, amount: sold - refunds - commission };
          });
          const add = (k: 'sold' | 'refunds' | 'commission' | 'amount') => stores.reduce((n, s) => n + s[k], 0);
          const adjusted = adjustments.reduce((n, a) => n + a.amount, 0);
          t = { rate, stores, sold: add('sold'), refunds: add('refunds'), commission: add('commission'), adjusted, carried: debt, amount: add('amount') + adjusted + debt, orders: list, refundList };
          debt = Math.min(0, t.amount);
        }
        const due = addDays(week, 9);
        const over = now >= dayStart(addDays(week, 7));
        const status: PayoutStatus = r.status === 'paid' ? 'paid' : !over ? 'week' : r.status === 'held' ? 'hold' : t.amount <= 0 ? 'none' : today > due ? 'overdue' : 'due';
        out.push({
          ...t, id: showPayout(Number(r.id)), partner: { id: partner.slug, name: partner.name, commission: partner.commission === null ? null : Number(partner.commission), bank: { holder: partner.bank_holder, last4: partner.bank_account_last4, ifsc: partner.bank_ifsc } }, weekStart: week, due, status, toPay: Math.max(0, t.amount),
          adjustments: adjustments.map((a) => ({ id: Number(a.id), amount: a.amount, reason: a.reason, by: a.by_name, at: new Date(a.created_at).toISOString() })),
          hold: r.status === 'held' ? { reason: r.hold_reason ?? '', by: r.held_by_name ?? 'ZapKart', at: (r.held_at ? new Date(r.held_at) : now).toISOString() } : null,
          paid: r.status === 'paid' ? { on: dateText(r.paid_on!), reference: r.paid_reference ?? '', by: r.paid_by_name ?? 'ZapKart', at: (r.paid_at ? new Date(r.paid_at) : now).toISOString() } : null,
          events: [],
        });
      }
    }
    return out;
  }

  /** Newest week first, then by business. Without each payout's order and refund lists (the detail page has them). */
  async list(viewer: StaffPrincipal): Promise<PayoutView[]> {
    const ids = await this.partnerIdsFor(viewer);
    if (!ids.length) return [];
    await this.ensureWeeks(ids);
    return this.build(await this.load(ids))
      .map((p) => ({ ...p, orders: [], refundList: [] }))
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart) || a.partner.name.localeCompare(b.partner.name));
  }

  /** One payout with its orders, refunds and history. */
  async get(id: number, viewer: StaffPrincipal): Promise<PayoutView> {
    const row = await this.db('payouts').where({ id }).first<PayoutRow | undefined>();
    if (!row || !(await this.partnerIdsFor(viewer)).includes(Number(row.partner_id))) throw this.notFound();
    await this.ensureWeeks([Number(row.partner_id)]);
    const p = this.build(await this.load([Number(row.partner_id)])).find((x) => x.id === showPayout(id))!;
    const { items } = await this.activity.list({ target: { type: 'payout', id }, limit: 100 });
    // The log line ends with "(PO-1001, Fresh Basket)": the history is already about that payout
    p.events = items.reverse().map((e) => ({ label: e.text.replace(/ \(PO-\d+, [^)]*\)$/, ''), by: e.byName, at: e.at }));
    return p;
  }

  private notFound() {
    return new NotFoundException({ code: 'NO_PAYOUT', message: 'This payout doesn’t exist, or you can’t see it.' });
  }

  /* ------------------------------------------------------------- Actions */

  /**
   * Runs a change with every payout row of the business locked (FOR UPDATE), so the numbers it checks
   * (what is owed, what moved from the week before) can't change underneath it. Then logs it and answers the payout.
   */
  private async change(id: number, viewer: StaffPrincipal, work: (p: PayoutView, row: PayoutRow, partner: PartnerRow, trx: Knex.Transaction) => Promise<string>) {
    const row = await this.db('payouts').where({ id }).first<PayoutRow | undefined>();
    if (!row || !(await this.partnerIdsFor(viewer)).includes(Number(row.partner_id))) throw this.notFound();
    let text = '';
    let partnerName = '';
    await this.db.transaction(async (trx) => {
      await trx('payouts').where('partner_id', row.partner_id).forUpdate().select('id');
      const data = await this.load([Number(row.partner_id)], trx);
      const fresh = data.rows.find((r) => Number(r.id) === id)!;
      const p = this.build(data).find((x) => x.id === showPayout(id))!;
      partnerName = data.partners[0].name;
      text = await work(p, fresh, data.partners[0], trx);
    });
    const storeId = await this.db('stores').where('partner_id', row.partner_id).orderBy('id').first<{ id: number } | undefined>('id');
    await this.activity.log({ by: { id: viewer.id, name: viewer.name }, area: 'payouts', text: `${text} (${showPayout(id)}, ${partnerName})`, storeId: storeId?.id ?? null, target: { type: 'payout', id } });
    return this.get(id, viewer);
  }

  /** Why money can't be sent for a payout that isn't due, in words. */
  private notDue(p: PayoutView) {
    const words: Record<PayoutStatus, string> = {
      week: 'This week isn’t over yet.', hold: 'This payout is on hold. Release it first.', paid: 'This payout is paid already.',
      none: 'There is nothing to pay for this week.', due: '', overdue: '',
    };
    return new ConflictException({ code: p.status === 'paid' ? 'PAYOUT_PAID' : 'PAYOUT_NOT_DUE', message: words[p.status], status: p.status });
  }

  /** The bank sent the money: record it and freeze the numbers. */
  pay(id: number, input: PayInput, viewer: StaffPrincipal) {
    return this.change(id, viewer, async (p, _row, partner, trx) => {
      if (p.status !== 'due' && p.status !== 'overdue') throw this.notDue(p);
      if (!partner.bank_holder || !partner.bank_account_last4 || !partner.bank_ifsc) {
        throw new ConflictException({ code: 'NO_BANK', message: 'Add the owner’s bank details before marking this as paid.' });
      }
      const today = indiaDay(new Date());
      if (input.paidOn > today) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'paidOn', message: 'The payment date can’t be in the future.' });
      if (input.paidOn < addDays(p.weekStart, 7)) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'paidOn', message: 'The payment date is before the week ended.' });
      const { rate, stores, sold, refunds, commission, adjusted, carried, amount, orders, refundList } = p;
      const totals: PayoutTotals = { rate, stores, sold, refunds, commission, adjusted, carried, amount, orders, refundList };
      try {
        await trx('payouts').where({ id }).update({
          status: 'paid', paid_on: input.paidOn, paid_reference: input.reference, paid_by: viewer.id, paid_by_name: viewer.name, paid_at: new Date(),
          totals: JSON.stringify(totals), hold_reason: null, held_by: null, held_by_name: null, held_at: null,
        });
      } catch (error) {
        if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ConflictException({ code: 'REFERENCE_USED', field: 'reference', message: 'Another payout has this bank reference.' });
        throw error;
      }
      return `Paid ${rupees(p.toPay)}`;
    });
  }

  hold(id: number, reason: string, viewer: StaffPrincipal) {
    return this.change(id, viewer, async (p, _row, _partner, trx) => {
      if (p.status !== 'due' && p.status !== 'overdue') throw this.notDue(p);
      await trx('payouts').where({ id }).update({ status: 'held', hold_reason: reason, held_by: viewer.id, held_by_name: viewer.name, held_at: new Date() });
      return `Put on hold: ${reason}`;
    });
  }

  release(id: number, viewer: StaffPrincipal) {
    return this.change(id, viewer, async (_p, row, _partner, trx) => {
      if (row.status !== 'held') throw new ConflictException({ code: 'NOT_HELD', message: 'This payout isn’t on hold.' });
      await trx('payouts').where({ id }).update({ status: 'open', hold_reason: null, held_by: null, held_by_name: null, held_at: null });
      return 'Released';
    });
  }

  adjust(id: number, input: AdjustInput, viewer: StaffPrincipal) {
    return this.change(id, viewer, async (p, _row, _partner, trx) => {
      if (p.status === 'paid') throw this.notDue(p);
      await trx('payout_adjustments').insert({ payout_id: id, amount: input.amount, reason: input.reason, by_staff_id: viewer.id, by_name: viewer.name });
      return `Adjustment ${signed(input.amount)}: ${input.reason}`;
    });
  }

  /** Takes an adjustment back while the payout isn't paid. After payment nothing changes: add a new adjustment to next week instead. */
  removeAdjustment(id: number, adjustmentId: number, viewer: StaffPrincipal) {
    return this.change(id, viewer, async (p, _row, _partner, trx) => {
      if (p.status === 'paid') throw this.notDue(p);
      const a = p.adjustments.find((x) => x.id === adjustmentId);
      if (!a) throw new NotFoundException({ code: 'NO_ADJUSTMENT', message: 'This adjustment isn’t on this payout.' });
      await trx('payout_adjustments').where({ id: adjustmentId, payout_id: id }).delete();
      return `Removed the adjustment ${signed(a.amount)}: ${a.reason}`;
    });
  }
}
