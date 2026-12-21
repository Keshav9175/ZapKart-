import { BadGatewayException, BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import { randomUUID } from 'node:crypto';
import type { StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import { showNumber, type AdminOrderView } from '../orders/orders.schemas.js';
import { OrdersService } from '../orders/orders.service.js';
import { RazorpayService } from '../orders/razorpay.service.js';
import { SettingsService } from '../settings/settings.service.js';
import type { NewFix } from './support.schemas.js';
import { TicketsService } from './tickets.service.js';

type Trx = Knex.Transaction;

interface OrderRow {
  id: number; customer_id: number; store_id: number; status: string; payment_method: 'upi' | 'card' | 'netbanking' | 'cod'; payment_state: string;
  item_total: number; delivery_fee: number; handling_fee: number; total: number; coupon_off: number; coupon: unknown; address: unknown;
  replaces_order_id: number | null;
}
interface ItemRow { id: number; product_id: number; pack_id: number; name: string; pack_label: string; image_url: string | null; quantity: number; price: number; mrp: number }
interface RefundRow {
  id: number; order_id: number; kind: 'refund' | 'replacement'; whole: number; amount: number; items_value: number; state: 'waiting' | 'sent' | 'done' | 'declined';
  ticket_id: number | null; upi: string | null; asked_by_name: string;
}
/** One chosen order item and how many of it. */
interface Pick { item: ItemRow; quantity: number }

const json = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const units = (picks: Pick[]) => { const n = picks.reduce((s, p) => s + p.quantity, 0); return `${n} item${n === 1 ? '' : 's'}`; };

/** One line for the order history, the ticket history and the activity log. Same words as the admin's fixText. */
function fixText(f: { kind: 'refund' | 'replacement'; whole: boolean; amount: number; state: string; replacementOrderId?: number | null; reason?: string }, picks: Pick[]) {
  const what = f.kind === 'refund' ? `${rupees(f.amount)}${f.whole ? '' : ` for ${units(picks)}`}` : `${units(picks)} worth ${rupees(f.amount)}`;
  if (f.state === 'waiting') return f.kind === 'refund' ? `Asked to refund ${what}` : `Asked to replace ${what}`;
  if (f.state === 'declined') return `Declined the ${f.kind} of ${rupees(f.amount)}${f.reason ? `: ${f.reason.toLowerCase()}` : ''}`;
  return f.kind === 'refund' ? `Refunded ${what}` : `Sent a replacement for ${units(picks)}${f.replacementOrderId ? `, ${showNumber(f.replacementOrderId)}` : ''}`;
}

/**
 * Refunds and replacements: the only way money or items go back to a shopper after an order.
 * Amounts are always worked out here from the order's own copy of the bill, never taken from the browser.
 * The order row is locked (SELECT … FOR UPDATE) while one is made, so two people can't give the same item back twice.
 * Above the refund limit it waits; an admin's yes is ONE conditional statement (… WHERE state = 'waiting').
 */
@Injectable()
export class RefundsService {
  private readonly logger = new Logger('Refunds');

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly orders: OrdersService,
    private readonly razorpay: RazorpayService,
    private readonly settings: SettingsService,
    private readonly tickets: TicketsService,
    private readonly activity: ActivityService,
  ) {}

  private no(code: string, message: string, extra: Record<string, unknown> = {}): never {
    throw new ConflictException({ code, message, ...extra });
  }

  /** What is left of each item: bought, minus what earlier refunds and replacements (not declined) covered. */
  private async state(trx: Trx, orderId: number) {
    const items = await trx('order_items').where({ order_id: orderId }).orderBy('id').select<ItemRow[]>('*');
    const earlier = await trx('refunds').where({ order_id: orderId }).whereNot('state', 'declined').select<RefundRow[]>('*');
    const covered = earlier.length
      ? await trx('refund_items as ri').join('refunds as r', 'r.id', 'ri.refund_id').whereIn('ri.refund_id', earlier.map((f) => f.id))
        .select<{ order_item_id: number; quantity: number; kind: 'refund' | 'replacement' }[]>('ri.order_item_id', 'ri.quantity', 'r.kind')
      : [];
    const left = (item: ItemRow) => item.quantity - covered.filter((c) => Number(c.order_item_id) === Number(item.id)).reduce((n, c) => n + c.quantity, 0);
    const refundedLines = covered.filter((c) => c.kind === 'refund');
    return { items, earlier, left, refundedLines };
  }

  /** The chosen items, checked against what is left. `whole`: everything left. */
  private choose(items: ItemRow[], left: (i: ItemRow) => number, body: NewFix): Pick[] {
    if (body.whole) return items.map((item) => ({ item, quantity: left(item) })).filter((p) => p.quantity > 0);
    const wanted = new Map<number, number>();
    for (const w of body.items) wanted.set(w.packId, (wanted.get(w.packId) ?? 0) + w.quantity);
    const picks: Pick[] = [];
    for (const [packId, quantity] of wanted) {
      const rows = items.filter((i) => Number(i.pack_id) === packId);
      if (!rows.length) throw new BadRequestException({ code: 'NOT_IN_ORDER', field: 'items', message: 'One of these items is not in this order.' });
      const canGive = rows.reduce((n, r) => n + left(r), 0);
      if (quantity > canGive) this.no('TOO_MANY', canGive ? `Only ${canGive} of ${rows[0].name} can still be given back.` : `${rows[0].name} was already given back.`, { packId });
      // Several rows of the same size (rare): fill them in order
      let still = quantity;
      for (const r of rows) {
        const take = Math.min(still, left(r));
        if (take > 0) picks.push({ item: r, quantity: take });
        still -= take;
      }
    }
    return picks;
  }

  /**
   * What the shopper gets back: what they paid for these items, after the coupon's share.
   * The share is counted together with earlier refunds, so several small refunds never add up to more than was paid.
   */
  private amountOf(order: OrderRow, items: ItemRow[], refundedLines: { order_item_id: number; quantity: number }[], picks: Pick[], whole: boolean) {
    const itemsValue = picks.reduce((n, p) => n + p.item.price * p.quantity, 0);
    const coupon = order.coupon ? json<{ delivery: boolean; packIds?: number[] | null }>(order.coupon) : null;
    let share = 0;
    if (coupon && !coupon.delivery && order.coupon_off) {
      const counts = (i: ItemRow) => !coupon.packIds?.length || coupon.packIds.includes(Number(i.pack_id));
      const all = items.filter(counts).reduce((n, i) => n + i.price * i.quantity, 0);
      const before = refundedLines.reduce((n, l) => { const i = items.find((x) => Number(x.id) === Number(l.order_item_id)); return n + (i && counts(i) ? i.price * l.quantity : 0); }, 0);
      const now = picks.filter((p) => counts(p.item)).reduce((n, p) => n + p.item.price * p.quantity, 0);
      const part = (v: number) => Math.round((order.coupon_off * v) / all);
      share = all ? part(before + now) - part(before) : 0;
    }
    // The whole order gives back delivery and handling too (a free-delivery coupon already paid the fee)
    const extra = whole ? order.delivery_fee - (coupon?.delivery ? order.coupon_off : 0) + order.handling_fee : 0;
    return { itemsValue, amount: itemsValue - share + extra };
  }

  /** Makes the free order that brings the items again, and takes them from the store's shelf. */
  private async makeReplacement(trx: Trx, order: OrderRow, picks: Pick[], ticketId: number | null, by: StaffPrincipal): Promise<number> {
    const store = await trx('stores').where({ id: order.store_id }).first<{ status: string; eta_minutes: number; name: string }>('status', 'eta_minutes', 'name');
    if (store.status !== 'open') this.no('STORE_INACTIVE', `ZapKart ${store.name} is not open, so it can’t send a replacement. Refund instead.`);
    for (const p of picks) {
      const took = await trx('inventory').where({ store_id: order.store_id, pack_id: p.item.pack_id, hidden: false }).where('stock', '>=', p.quantity).decrement('stock', p.quantity);
      if (!took) this.no('OUT_OF_STOCK', `${p.item.name} is out of stock, so it can’t be sent again. Refund it instead.`, { packId: Number(p.item.pack_id) });
    }
    const now = new Date();
    const [id] = await trx('orders').insert({
      customer_id: order.customer_id, store_id: order.store_id, status: 'placed', placed_at: now, eta_minutes: store.eta_minutes,
      item_total: 0, mrp_total: 0, delivery_fee: 0, handling_fee: 0, total: 0, address: JSON.stringify(json(order.address)),
      note: `Replacement for ${showNumber(Number(order.id))}`, payment_method: order.payment_method, payment_state: 'free',
      idempotency_key: randomUUID(), replaces_order_id: order.id, replaces_ticket_id: ticketId,
    });
    await trx('order_items').insert(picks.map((p) => ({
      order_id: id, product_id: p.item.product_id, pack_id: p.item.pack_id, name: p.item.name, pack_label: p.item.pack_label, image_url: p.item.image_url,
      quantity: p.quantity, price: 0, mrp: p.item.mrp,
    })));
    await trx('order_events').insert({ order_id: id, label: `Replacement for ${showNumber(Number(order.id))}, nothing to pay`, by_staff_id: by.id, by_name: by.name, at: now });
    return Number(id);
  }

  /** Money refunds change how the order reads: part refunded, or refunded when everything paid came back. */
  private async settle(trx: Trx, orderId: number) {
    const order = await trx('orders').where({ id: orderId }).first<{ total: number; payment_state: string }>('total', 'payment_state');
    const given = await trx('refunds').where({ order_id: orderId, kind: 'refund' }).whereIn('state', ['sent', 'done']).sum<{ n: number | null }[]>('amount as n');
    const sum = Number(given[0].n ?? 0);
    if (sum > 0) await trx('orders').where({ id: orderId }).update({ payment_state: sum >= order.total ? 'refunded' : 'part_refunded' });
  }

  /**
   * Sends the money through Razorpay for orders paid online. Cash orders: support sends it by UPI, and this records it.
   * Partial refunds work: Razorpay takes any amount up to what is left of the payment.
   */
  private async sendMoney(orderId: number, refundId: number, amount: number, method: OrderRow['payment_method']) {
    if (method === 'cod') return;
    const payment = await this.db('payments').where({ order_id: orderId, status: 'paid' }).orderBy('id', 'desc').first<{ id: number; provider_payment_id: string; amount: number } | undefined>('id', 'provider_payment_id', 'amount');
    if (!payment) throw new BadGatewayException({ code: 'NO_PAYMENT', message: 'We can’t find the online payment of this order.' });
    const refund = await this.razorpay.refund(payment.provider_payment_id, amount);
    await this.db.transaction(async (trx) => {
      await trx('refunds').where({ id: refundId }).update({ provider_refund_id: refund.id });
      const back = await trx('refunds').where({ order_id: orderId, kind: 'refund' }).whereIn('state', ['sent', 'done']).sum<{ n: number | null }[]>('amount as n');
      if (Number(back[0].n ?? 0) >= payment.amount) await trx('payments').where({ id: payment.id }).update({ status: 'refunded', refund_id: refund.id });
    });
  }

  private async written(orderId: number, ticketId: number | null, storeId: number, label: string, by: StaffPrincipal) {
    if (ticketId) await this.tickets.working(ticketId, label, by);
    await this.activity.log({ by, area: 'orders', text: `${label} (${showNumber(orderId)})`, storeId, target: { type: 'order', id: orderId } });
  }

  /* ================================================================ asking */

  async create(viewer: StaffPrincipal, orderId: number, body: NewFix): Promise<{ order: AdminOrderView; replacement: AdminOrderView | null }> {
    await this.orders.adminGet(viewer, orderId); // 404 for another store's order
    let ticket: { id: number; order_id: number | null; upi: string | null } | undefined;
    if (body.ticketId) {
      ticket = await this.db('tickets').where({ id: body.ticketId }).first<typeof ticket>('id', 'order_id', 'upi');
      if (!ticket || Number(ticket.order_id) !== orderId) throw new BadRequestException({ code: 'NO_TICKET', field: 'ticketId', message: 'This ticket is not about this order.' });
    }
    const limit = (await this.settings.get()).refundLimit;

    const made = await this.db.transaction(async (trx) => {
      const order = await trx('orders').where({ id: orderId }).forUpdate().first<OrderRow>('*');
      const replacement = body.kind === 'replacement';
      if (order.replaces_order_id) this.no('NOT_REFUNDABLE', 'This is a free replacement order. Give back on the first order instead.');
      if (!['delivered', 'cancelled'].includes(order.status)) this.no('NOT_FINISHED', 'Wait until the order is delivered or cancelled.');
      if (replacement && order.status !== 'delivered') this.no('NOT_DELIVERED', 'Only delivered items can be sent again.');
      if (order.payment_state === 'refunded') this.no('NOTHING_LEFT', 'Everything paid for this order was already refunded.');
      if (!['paid', 'part_refunded'].includes(order.payment_state)) this.no('NOT_PAID', 'Nothing was paid for this order, so there is nothing to give back.');
      const { items, earlier, left, refundedLines } = await this.state(trx, orderId);
      if (earlier.some((f) => f.state === 'waiting')) this.no('FIX_WAITING', 'A request on this order waits for an admin. Answer it first.');
      const picks = this.choose(items, left, body);
      if (!picks.length && !(body.whole && order.status === 'cancelled')) this.no('NOTHING_LEFT', 'Everything on this order was already given back.');

      const { itemsValue, amount: worth } = this.amountOf(order, items, refundedLines, picks, body.whole);
      const paidBack = earlier.filter((f) => f.kind === 'refund').reduce((n, f) => n + f.amount, 0);
      // Never more than the shopper paid, whatever earlier refunds did
      const amount = replacement ? itemsValue : Math.min(worth, order.total - paidBack);
      if (amount <= 0 && !replacement) this.no('NOTHING_LEFT', 'Everything paid for this order was already refunded.');
      const waits = earlier.reduce((n, f) => n + f.amount, 0) + amount > limit && !viewer.permissions.has('refunds.approve');

      const now = new Date();
      const replacementId = replacement && !waits ? await this.makeReplacement(trx, order, picks, ticket?.id ?? null, viewer) : null;
      const state = waits ? 'waiting' : replacement ? 'done' : 'sent';
      const [id] = await trx('refunds').insert({
        order_id: orderId, kind: body.kind, whole: body.whole, amount, items_value: itemsValue, state,
        asked_by: viewer.id, asked_by_name: viewer.name, asked_at: now,
        ...(!waits && { decided_by: viewer.id, decided_by_name: viewer.name, decided_at: now }),
        ticket_id: ticket?.id ?? null, replacement_order_id: replacementId,
        upi: order.payment_method === 'cod' && !replacement ? (body.upi ?? ticket?.upi ?? null) : null,
      });
      if (picks.length) await trx('refund_items').insert(picks.map((p) => ({ refund_id: id, order_item_id: p.item.id, quantity: p.quantity })));
      const label = fixText({ kind: body.kind, whole: body.whole, amount, state, replacementOrderId: replacementId }, picks);
      await trx('order_events').insert({ order_id: orderId, label, by_staff_id: viewer.id, by_name: viewer.name, at: now });
      if (state === 'sent') await this.settle(trx, orderId);
      return { id: Number(id), label, amount, state, replacementId, method: order.payment_method, storeId: Number(order.store_id) };
    });

    if (made.state === 'sent') {
      try {
        await this.sendMoney(orderId, made.id, made.amount, made.method);
      } catch (error) {
        // The money did not go: take the refund back so it can be tried again
        this.logger.error(`Refund on ${showNumber(orderId)} failed: ${(error as Error).message}`);
        await this.db.transaction(async (trx) => {
          await trx('refunds').where({ id: made.id }).delete();
          await trx('order_events').insert({ order_id: orderId, label: `Refund of ${rupees(made.amount)} failed, try again`, by_staff_id: viewer.id, by_name: viewer.name, at: new Date() });
          await trx('orders').where({ id: orderId }).update({ payment_state: 'paid' });
          await this.settle(trx, orderId);
        });
        throw new BadGatewayException({ code: 'REFUND_FAILED', message: 'Razorpay did not take the refund. Nothing was sent. Try again in a minute.' });
      }
    }
    await this.written(orderId, ticket?.id ?? null, made.storeId, made.label, viewer);
    return {
      order: await this.orders.adminGet(viewer, orderId),
      replacement: made.replacementId ? await this.orders.adminGet(viewer, made.replacementId) : null,
    };
  }

  /* ============================================================== deciding */

  private async waiting(viewer: StaffPrincipal, refundId: number) {
    const fix = await this.db('refunds').where({ id: refundId }).first<RefundRow | undefined>('*');
    if (!fix) throw new NotFoundException({ code: 'NO_REFUND', message: 'We can’t find this request.' });
    await this.orders.adminGet(viewer, Number(fix.order_id)); // 404 for another store's order
    if (fix.state !== 'waiting') this.answered();
    return fix;
  }

  private answered(): never {
    this.no('FIX_MOVED', 'Someone already answered this request. Reload to see it now.');
  }

  private async picksOf(trx: Trx | Knex, refundId: number): Promise<Pick[]> {
    const rows = await trx('refund_items as ri').join('order_items as i', 'i.id', 'ri.order_item_id').where('ri.refund_id', refundId).select<(ItemRow & { taken: number })[]>('i.*', 'ri.quantity as taken');
    return rows.map((r) => ({ item: r, quantity: r.taken }));
  }

  async approve(viewer: StaffPrincipal, refundId: number): Promise<{ order: AdminOrderView; replacement: AdminOrderView | null }> {
    const fix = await this.waiting(viewer, refundId);
    const orderId = Number(fix.order_id);
    const done = await this.db.transaction(async (trx) => {
      const order = await trx('orders').where({ id: orderId }).forUpdate().first<OrderRow>('*');
      const picks = await this.picksOf(trx, refundId);
      const replacement = fix.kind === 'replacement';
      const now = new Date();
      // The yes is one statement: if someone else answered first, nothing changes
      const changed = await trx('refunds').where({ id: refundId, state: 'waiting' }).update({ state: replacement ? 'done' : 'sent', decided_by: viewer.id, decided_by_name: viewer.name, decided_at: now });
      if (!changed) this.answered();
      const replacementId = replacement ? await this.makeReplacement(trx, order, picks, fix.ticket_id, viewer) : null;
      if (replacementId) await trx('refunds').where({ id: refundId }).update({ replacement_order_id: replacementId });
      const label = fixText({ kind: fix.kind, whole: !!fix.whole, amount: fix.amount, state: 'done', replacementOrderId: replacementId }, picks);
      await trx('order_events').insert({ order_id: orderId, label, by_staff_id: viewer.id, by_name: viewer.name, at: now });
      if (!replacement) await this.settle(trx, orderId);
      return { label, replacementId, method: order.payment_method, storeId: Number(order.store_id) };
    });

    if (fix.kind === 'refund') {
      try {
        await this.sendMoney(orderId, refundId, fix.amount, done.method);
      } catch (error) {
        // The money did not go: the request waits again
        this.logger.error(`Refund on ${showNumber(orderId)} failed: ${(error as Error).message}`);
        await this.db.transaction(async (trx) => {
          await trx('refunds').where({ id: refundId }).update({ state: 'waiting', decided_by: null, decided_by_name: null, decided_at: null });
          await trx('order_events').insert({ order_id: orderId, label: `Refund of ${rupees(fix.amount)} failed, try again`, by_staff_id: viewer.id, by_name: viewer.name, at: new Date() });
          await trx('orders').where({ id: orderId }).update({ payment_state: 'paid' });
          await this.settle(trx, orderId);
        });
        throw new BadGatewayException({ code: 'REFUND_FAILED', message: 'Razorpay did not take the refund. It still waits. Try again in a minute.' });
      }
    }
    await this.written(orderId, fix.ticket_id === null ? null : Number(fix.ticket_id), done.storeId, done.label, viewer);
    return {
      order: await this.orders.adminGet(viewer, orderId),
      replacement: done.replacementId ? await this.orders.adminGet(viewer, done.replacementId) : null,
    };
  }

  /** The person who asked sees the reason. The shopper is not told. */
  async decline(viewer: StaffPrincipal, refundId: number, reason: string): Promise<AdminOrderView> {
    const fix = await this.waiting(viewer, refundId);
    const orderId = Number(fix.order_id);
    const label = fixText({ kind: fix.kind, whole: !!fix.whole, amount: fix.amount, state: 'declined', reason }, []);
    const storeId = await this.db.transaction(async (trx) => {
      const now = new Date();
      const changed = await trx('refunds').where({ id: refundId, state: 'waiting' }).update({ state: 'declined', reason, decided_by: viewer.id, decided_by_name: viewer.name, decided_at: now });
      if (!changed) this.answered();
      await trx('order_events').insert({ order_id: orderId, label, by_staff_id: viewer.id, by_name: viewer.name, at: now });
      return (await trx('orders').where({ id: orderId }).first<{ store_id: number }>('store_id')).store_id;
    });
    await this.written(orderId, fix.ticket_id === null ? null : Number(fix.ticket_id), Number(storeId), label, viewer);
    return this.orders.adminGet(viewer, orderId);
  }
}
