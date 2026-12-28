import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Model } from 'mongoose';
import { canSeeStore, storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { AddressesService } from '../addresses/addresses.service.js';
import { CartService } from '../cart/cart.service.js';
import { CouponsService, type AppliedCoupon } from '../coupons/coupons.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import { SettingsService } from '../settings/settings.service.js';
import { TicketThread } from '../support/ticket-thread.schema.js';
import {
  showNumber, showTicket,
  type AdminFix, type AdminListQuery, type AdminOrderView, type MoveOrder, type OrderStatus, type OrderView, type PaymentMethod, type PaymentState, type PlaceOrder, type VerifyPayment,
} from './orders.schemas.js';
import { repeat } from '../common/jobs.js';
import { RazorpayService, type RazorpayPayment } from './razorpay.service.js';

type Db = Knex | Knex.Transaction;

/** Cash is only taken up to ₹2,000 (the website says the same). */
const CASH_LIMIT = 200_000;
/** An online payment left open longer than this is checked with Razorpay, then paid or cancelled. */
const PAYMENT_WINDOW_MS = 15 * 60_000;
const SWEEP_EVERY_MS = 60_000;

const methodNames: Record<PaymentMethod, string> = { upi: 'UPI', card: 'card', netbanking: 'net banking', cod: 'cash on delivery' };
/** The step before each step: an order moves one step at a time. */
const before: Record<Exclude<MoveOrder['to'], 'cancelled'>, OrderStatus> = { accepted: 'placed', packed: 'accepted', out_for_delivery: 'packed', delivered: 'out_for_delivery' };
const stepWords: Record<MoveOrder['to'], string> = { accepted: 'Accepted', packed: 'Packed', out_for_delivery: 'Handed to the rider', delivered: 'Delivered', cancelled: 'Cancelled' };
const statusWords: Record<OrderStatus, string> = { placed: 'new', accepted: 'accepted', packed: 'packed', out_for_delivery: 'on its way', delivered: 'delivered', cancelled: 'cancelled' };

const timeInIndia = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const json = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;

interface OrderRow {
  id: number; customer_id: number; store_id: number; status: OrderStatus; placed_at: Date; eta_minutes: number;
  item_total: number; mrp_total: number; delivery_fee: number; handling_fee: number; total: number; address: unknown; note: string | null;
  payment_method: PaymentMethod; payment_state: PaymentState; paid_at: Date | null; rider_name: string | null;
  accepted_at: Date | null; packed_at: Date | null; out_for_delivery_at: Date | null; delivered_at: Date | null; cancelled_at: Date | null;
  cancel_reason: string | null; cancelled_by: OrderView['cancelledBy']; store_slug: string; store_name: string;
  coupon_id: number | null; coupon_off: number; coupon: unknown;
  replaces_order_id: number | null; replaces_ticket_id: number | null;
}
interface RefundRow {
  id: number; order_id: number; kind: 'refund' | 'replacement'; whole: number; amount: number; items_value: number; state: AdminFix['state'];
  asked_by_name: string; asked_at: Date; decided_by_name: string | null; decided_at: Date | null; reason: string | null;
  ticket_id: number | null; replacement_order_id: number | null; upi: string | null; provider_refund_id: string | null;
}
interface ItemRow { order_id: number; product_slug: string; pack_id: number; name: string; pack_label: string; image_url: string | null; quantity: number; price: number; mrp: number }
interface PaymentRow { id: number; order_id: number; provider_order_id: string; provider_payment_id: string | null; method: string | null; amount: number; status: string; refund_id: string | null }

/**
 * Orders: placing them (with stock and money in one MySQL transaction), paying online, and moving them along.
 * Every status change is ONE conditional statement (… WHERE id = ? AND status = 'accepted'):
 * if two people click at once, only the first wins, and the second hears that the order already moved.
 */
@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Orders');
  private stopSweeping?: () => void;

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly addresses: AddressesService,
    private readonly settings: SettingsService,
    private readonly razorpay: RazorpayService,
    private readonly activity: ActivityService,
    private readonly coupons: CouponsService,
    private readonly cart: CartService,
    @InjectModel(TicketThread.name) private readonly threads: Model<TicketThread>,
  ) {}

  onModuleInit() {
    // Payments whose page was closed or lost: ask Razorpay what happened, then finish them
    this.stopSweeping = repeat(SWEEP_EVERY_MS, () => this.sweepPayments().catch((e: Error) => this.logger.warn(`Payment check failed: ${e.message}`)));
  }

  onModuleDestroy() {
    this.stopSweeping?.();
  }

  /* ================================================================ reading */

  private baseQuery(db: Db = this.db) {
    return db('orders as o').join('stores as s', 's.id', 'o.store_id').select<OrderRow[]>('o.*', 's.slug as store_slug', 's.name as store_name');
  }

  /** Refunds and replacements of these orders, oldest first, as the admin sees them. */
  async fixesFor(orderIds: number[], db: Db = this.db): Promise<Map<number, AdminFix[]>> {
    const byOrder = new Map<number, AdminFix[]>();
    if (!orderIds.length) return byOrder;
    // The replacement order's delivery time: the shopper sees "on the way" until it arrives
    const refunds = await db('refunds as f').leftJoin('orders as ro', 'ro.id', 'f.replacement_order_id').whereIn('f.order_id', orderIds).orderBy('f.id')
      .select<(RefundRow & { replacement_delivered_at: Date | null })[]>('f.*', 'ro.delivered_at as replacement_delivered_at');
    const lines = refunds.length
      ? await db('refund_items as r').join('order_items as i', 'i.id', 'r.order_item_id').whereIn('r.refund_id', refunds.map((f) => f.id))
        .select<{ refund_id: number; pack_id: number; quantity: number }[]>('r.refund_id', 'i.pack_id', 'r.quantity')
      : [];
    for (const f of refunds) {
      const list = byOrder.get(Number(f.order_id)) ?? [];
      list.push({
        id: Number(f.id), kind: f.kind, whole: !!f.whole, amount: f.amount, itemsValue: f.items_value, state: f.state,
        items: lines.filter((l) => Number(l.refund_id) === Number(f.id)).map((l) => ({ packId: Number(l.pack_id), quantity: l.quantity })),
        askedBy: f.asked_by_name, askedAt: iso(f.asked_at)!, decidedBy: f.decided_by_name, decidedAt: iso(f.decided_at), reason: f.reason,
        ticketId: f.ticket_id ? showTicket(Number(f.ticket_id)) : null, replacementOrderId: f.replacement_order_id ? showNumber(Number(f.replacement_order_id)) : null,
        replacementDeliveredAt: iso(f.replacement_delivered_at), upi: f.upi, providerRefundId: f.provider_refund_id,
      });
      byOrder.set(Number(f.order_id), list);
    }
    return byOrder;
  }

  /** `full`: refunds as the admin sees them (who asked, why declined). The shopper gets the short form. */
  private async withItems(rows: OrderRow[], db: Db = this.db, full = false): Promise<OrderView[]> {
    if (!rows.length) return [];
    const [items, fixes] = await Promise.all([
      db('order_items as i').join('products as p', 'p.id', 'i.product_id').whereIn('i.order_id', rows.map((r) => r.id)).orderBy('i.id')
        .select<ItemRow[]>('i.order_id', 'p.slug as product_slug', 'i.pack_id', 'i.name', 'i.pack_label', 'i.image_url', 'i.quantity', 'i.price', 'i.mrp'),
      this.fixesFor(rows.map((r) => Number(r.id)), db),
    ]);
    return rows.map((o) => {
      const address = json<OrderView['address']>(o.address);
      const times: Record<string, string> = {};
      for (const step of ['accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const) {
        const at = o[`${step}_at`];
        if (at) times[step] = iso(at)!;
      }
      return {
        id: showNumber(Number(o.id)), status: o.status, placedAt: iso(o.placed_at)!, etaMinutes: o.eta_minutes,
        store: { id: o.store_slug, name: `ZapKart ${o.store_name}` },
        lines: items.filter((i) => Number(i.order_id) === Number(o.id)).map((i) => ({
          productId: i.product_slug, packId: Number(i.pack_id), name: i.name, pack: i.pack_label, image: i.image_url, quantity: i.quantity, price: i.price, mrp: i.mrp,
        })),
        bill: { itemTotal: o.item_total, mrpTotal: o.mrp_total, deliveryFee: o.delivery_fee, handlingFee: o.handling_fee, couponOff: o.coupon_off, total: o.total },
        address, note: o.note,
        payment: { method: o.payment_method, state: o.payment_state, paidAt: iso(o.paid_at) },
        times, rider: o.rider_name, cancelReason: o.cancel_reason, cancelledBy: o.cancelled_by,
        coupon: o.coupon ? (({ code, delivery, packIds }) => ({ code, delivery, packIds: packIds ?? null }))(json<{ code: string; delivery: boolean; packIds?: number[] }>(o.coupon)) : null,
        fixes: (fixes.get(Number(o.id)) ?? []).map((f) => (full ? f : {
          id: f.id, kind: f.kind, whole: f.whole, amount: f.amount, state: f.state, items: f.items, askedAt: f.askedAt, decidedAt: f.decidedAt,
          ticketId: f.ticketId, replacementOrderId: f.replacementOrderId, replacementDeliveredAt: f.replacementDeliveredAt, upi: f.upi,
        })),
        replaces: o.replaces_order_id ? { orderId: showNumber(Number(o.replaces_order_id)), ticketId: o.replaces_ticket_id ? showTicket(Number(o.replaces_ticket_id)) : null } : null,
      };
    });
  }

  /** The shopper's last 100 orders, newest first. Orders whose payment failed were never placed, so they don't show. */
  async listMine(customerId: number): Promise<OrderView[]> {
    const rows = await this.baseQuery().where('o.customer_id', customerId).whereNot('o.payment_state', 'failed').orderBy('o.id', 'desc').limit(100);
    return this.withItems(rows);
  }

  async getMine(customerId: number, id: number, db: Db = this.db): Promise<OrderView> {
    const row = await this.baseQuery(db).where({ 'o.id': id, 'o.customer_id': customerId }).first();
    if (!row) throw new NotFoundException({ code: 'NO_ORDER', message: 'We can’t find this order.' });
    return (await this.withItems([row], db))[0];
  }

  /* ================================================================ placing */

  /** Which store delivers to this PIN code, and can it take an order now? */
  private async storeFor(pincode: string, db: Db) {
    const store = await db('stores as s').join('store_pincodes as p', 'p.store_id', 's.id').where('p.pincode', pincode).whereIn('s.status', ['open', 'paused'])
      .first<{ id: number; name: string; status: string; opens_at: string; closes_at: string; eta_minutes: number } | undefined>('s.id', 's.name', 's.status', 's.opens_at', 's.closes_at', 's.eta_minutes');
    if (!store) throw new BadRequestException({ code: 'NO_STORE', field: 'addressId', message: 'We don’t deliver to this PIN code yet.' });
    const now = timeInIndia();
    if (store.status !== 'open' || now < store.opens_at.slice(0, 5) || now >= store.closes_at.slice(0, 5)) {
      throw new ConflictException({ code: 'STORE_CLOSED', message: `ZapKart ${store.name} isn’t taking orders right now. Your cart is saved.` });
    }
    return store;
  }

  async place(customerId: number, idempotencyKey: string, body: PlaceOrder): Promise<{ order: OrderView; payment: { keyId: string; providerOrderId: string; amount: number; currency: 'INR' } | null }> {
    // 1. The same key again (a double click, or a retry after a lost answer): give back the first order
    const again = await this.db('orders').where({ customer_id: customerId, idempotency_key: idempotencyKey }).first<{ id: number } | undefined>('id');
    if (again) return this.placedAnswer(customerId, again.id);

    const customer = await this.db('customers').where({ id: customerId }).first<{ blocked: number } | undefined>('blocked');
    if (!customer) throw new NotFoundException({ code: 'NO_ACCOUNT', message: 'We can’t find your account.' });
    if (customer.blocked) throw new ForbiddenException({ code: 'BLOCKED', message: 'This account can’t place orders. Please contact support.' });

    const address = await this.addresses.get(customerId, body.addressId);
    const store = await this.storeFor(address.pincode, this.db);
    const rules = await this.settings.get();

    // 2. The same size twice in the list counts as one line
    const wanted = new Map<number, number>();
    for (const l of body.lines) wanted.set(l.packId, (wanted.get(l.packId) ?? 0) + l.quantity);
    for (const [, q] of wanted) {
      if (q > rules.maxPerItem) throw new BadRequestException({ code: 'TOO_MANY', field: 'lines', message: `You can order up to ${rules.maxPerItem} of one item.` });
    }

    // 3. Fresh prices from MySQL. Never trust prices sent by the browser.
    const packs = await this.db('product_packs as k').join('products as p', 'p.id', 'k.product_id').whereIn('k.id', [...wanted.keys()])
      .select<{ id: number; product_id: number; category_id: number; slug: string; name: string; image_url: string | null; label: string; price: number; mrp: number; active: number; status: string }[]>(
        'k.id', 'k.product_id', 'p.category_id', 'p.slug', 'p.name', 'p.image_url', 'k.label', 'k.price', 'k.mrp', 'k.active', 'p.status');
    for (const packId of wanted.keys()) {
      const k = packs.find((x) => Number(x.id) === packId);
      if (!k || !k.active || k.status !== 'live') {
        throw new ConflictException({ code: 'NOT_AVAILABLE', productId: k?.slug, message: `${k?.name ?? 'An item in your cart'} isn’t sold any more. Remove it to continue.` });
      }
    }
    const lines = packs.map((k) => ({ ...k, id: Number(k.id), quantity: wanted.get(Number(k.id))! }));

    // 4. The bill, worked out here the same way the website does
    const itemTotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
    const mrpTotal = lines.reduce((sum, l) => sum + l.mrp * l.quantity, 0);
    if (itemTotal < rules.minimumOrder) throw new BadRequestException({ code: 'TOO_SMALL', message: `Add items worth ₹${(rules.minimumOrder - itemTotal) / 100} more to order.` });
    const deliveryFee = itemTotal >= rules.freeDeliveryFrom ? 0 : rules.deliveryFee;
    // The coupon, checked by the same rules as the cart. Throws 409 COUPON_PROBLEM with the reason.
    const couponAt = { customerId, storeId: store.id, deliveryFee, lines: lines.map((l) => ({ packId: l.id, categoryId: Number(l.category_id), amount: l.price * l.quantity })) };
    let coupon: AppliedCoupon | undefined = body.couponCode ? await this.coupons.apply(this.db, body.couponCode, couponAt) : undefined;
    const total = itemTotal + deliveryFee + rules.handlingFee - (coupon?.off ?? 0);
    if (total !== body.expectedTotal) {
      throw new ConflictException({ code: 'PRICE_CHANGED', total, message: `Prices changed while you were shopping. The new total is ₹${total / 100}.` });
    }
    const cash = body.paymentMethod === 'cod';
    if (cash && (!rules.cashOnDelivery || total > CASH_LIMIT)) {
      throw new BadRequestException({ code: 'NO_CASH', field: 'paymentMethod', message: rules.cashOnDelivery ? 'Cash on delivery is only for orders up to ₹2,000.' : 'Cash on delivery is off right now. Please pay online.' });
    }

    // 5. For online payment, Razorpay's order first: if Razorpay is down, nothing was taken from the shelf
    const receipt = `ck-${customerId}-${idempotencyKey.slice(0, 8)}`;
    const providerOrder = cash ? undefined : await this.razorpay.createOrder(total, receipt);

    // 6. One transaction: stock, order, items, timeline, payment row. All saved, or none.
    let orderId: number;
    try {
      orderId = await this.db.transaction(async (trx) => {
        // Holds the shopper's row: their account can't be deleted while the order is being made
        const still = await trx('customers').where({ id: customerId }).whereNull('deleted_at').forUpdate().first('id');
        if (!still) throw new NotFoundException({ code: 'NO_ACCOUNT', message: 'We can’t find your account.' });
        // Always in pack order, like a bulk stock change: two people changing the same shelf wait for each other instead of clashing
        for (const l of [...lines].sort((a, b) => a.id - b.id)) {
          const took = await trx('inventory').where({ store_id: store.id, pack_id: l.id, hidden: false }).where('stock', '>=', l.quantity).decrement('stock', l.quantity);
          if (!took) {
            const shelf = await trx('inventory').where({ store_id: store.id, pack_id: l.id }).first<{ stock: number; hidden: number } | undefined>('stock', 'hidden');
            const left = shelf && !shelf.hidden ? shelf.stock : 0;
            throw new ConflictException({
              code: 'OUT_OF_STOCK', productId: l.slug, packId: l.id, left,
              message: left ? `Only ${left} left of ${l.name} (${l.label}). Change the amount to continue.` : `${l.name} (${l.label}) just sold out.`,
            });
          }
        }
        if (coupon) {
          // Again with the coupon row locked, then take one use: two orders with one code can't both slip past a limit
          const sure = await this.coupons.apply(trx, coupon.code, couponAt, true);
          if (sure.off !== coupon.off) throw new ConflictException({ code: 'PRICE_CHANGED', total: total - coupon.off + sure.off, message: 'The coupon changed while you were shopping. Check the new total.' });
          await this.coupons.take(trx, coupon.couponId, coupon.code);
          coupon = sure;
        }
        const now = new Date();
        const [id] = await trx('orders').insert({
          customer_id: customerId, store_id: store.id, status: 'placed', placed_at: now, eta_minutes: store.eta_minutes,
          item_total: itemTotal, mrp_total: mrpTotal, delivery_fee: deliveryFee, handling_fee: rules.handlingFee, total,
          address: JSON.stringify({ label: address.label, line: address.line, pincode: address.pincode, receiver: address.receiverName, phone: address.receiverPhone }),
          note: body.note ?? null, payment_method: body.paymentMethod, payment_state: cash ? 'due' : 'pending', idempotency_key: idempotencyKey,
          coupon_id: coupon?.couponId ?? null, coupon_off: coupon?.off ?? 0,
          coupon: coupon ? JSON.stringify({ code: coupon.code, delivery: coupon.delivery, packIds: coupon.packIds }) : null,
        });
        await trx('order_items').insert(lines.map((l) => ({
          order_id: id, product_id: l.product_id, pack_id: l.id, name: l.name, pack_label: l.label, image_url: l.image_url, quantity: l.quantity, price: l.price, mrp: l.mrp,
        })));
        await trx('order_events').insert({ order_id: id, label: cash ? 'Order placed, cash on delivery' : `Waiting for payment by ${methodNames[body.paymentMethod]}`, at: now });
        if (providerOrder) await trx('payments').insert({ order_id: id, provider_order_id: providerOrder.id, amount: total, status: 'created' });
        return id;
      });
    } catch (error) {
      // Two requests with the same key at the same moment: the unique index lets only one in
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        const first = await this.db('orders').where({ customer_id: customerId, idempotency_key: idempotencyKey }).first<{ id: number }>('id');
        return this.placedAnswer(customerId, first.id);
      }
      throw error;
    }
    // Paid online: the cart waits until the money is in (settlePayment)
    if (cash) await this.cart.takeOut(customerId, lines.map((l) => ({ packId: l.id, quantity: l.quantity })));
    return this.placedAnswer(customerId, orderId);
  }

  /** The order, plus what the payment window needs while it is still unpaid. */
  private async placedAnswer(customerId: number, orderId: number) {
    const order = await this.getMine(customerId, orderId);
    const open = order.payment.state === 'pending'
      ? await this.db('payments').where({ order_id: orderId, status: 'created' }).orderBy('id', 'desc').first<PaymentRow | undefined>()
      : undefined;
    return {
      order,
      payment: open ? { keyId: this.razorpay.publicKey, providerOrderId: open.provider_order_id, amount: open.amount, currency: 'INR' as const } : null,
    };
  }

  /* ================================================================ paying */

  /** The payment window said "paid". Check the signature, ask Razorpay, then mark the order paid. Safe to call twice. */
  async verifyPayment(customerId: number, orderId: number, body: VerifyPayment): Promise<OrderView> {
    const order = await this.getMine(customerId, orderId);
    const payment = await this.db('payments').where({ order_id: orderId, provider_order_id: body.providerOrderId }).first<PaymentRow | undefined>();
    if (!payment) throw new NotFoundException({ code: 'NO_PAYMENT', message: 'We can’t find this payment.' });
    if (payment.status === 'paid' && payment.provider_payment_id === body.paymentId) return order; // already done
    if (!this.razorpay.signatureOk(body.providerOrderId, body.paymentId, body.signature)) {
      throw new BadRequestException({ code: 'BAD_SIGNATURE', message: 'We couldn’t confirm this payment. If money was taken, it comes back by itself.' });
    }
    const paid = await this.razorpay.getPayment(body.paymentId);
    if (paid.order_id !== payment.provider_order_id || paid.amount !== payment.amount) {
      throw new BadRequestException({ code: 'BAD_SIGNATURE', message: 'This payment doesn’t match the order.' });
    }
    await this.settlePayment(payment, paid);
    return this.getMine(customerId, orderId);
  }

  /**
   * Razorpay says this payment happened. Capture it if needed, then mark it paid.
   * If the order was cancelled meanwhile (the window was open too long), the money goes straight back.
   */
  private async settlePayment(payment: PaymentRow, paid: RazorpayPayment) {
    let state = paid.status;
    if (state === 'authorized') state = (await this.razorpay.capture(paid.id, payment.amount)).status;
    if (state !== 'captured') return false;
    const method = (['upi', 'card', 'netbanking'] as const).find((m) => m === paid.method) ?? null;
    const now = new Date();
    const accepted = await this.db.transaction(async (trx) => {
      const changed = await trx('orders').where({ id: payment.order_id, payment_state: 'pending' }).whereNot('status', 'cancelled')
        .update({ payment_state: 'paid', paid_at: now, placed_at: now, ...(method && { payment_method: method }) });
      await trx('payments').where({ id: payment.id }).whereNot('status', 'paid').update({ status: 'paid', provider_payment_id: paid.id, method, paid_at: now });
      if (changed) await trx('order_events').insert({ order_id: payment.order_id, label: `Paid by ${methodNames[method ?? 'upi']}`, at: now });
      return changed > 0;
    });
    if (accepted) {
      const order = await this.db('orders').where({ id: payment.order_id }).first<{ customer_id: number }>('customer_id');
      const items = await this.db('order_items').where({ order_id: payment.order_id }).select<{ pack_id: number; quantity: number }[]>('pack_id', 'quantity');
      await this.cart.takeOut(Number(order.customer_id), items.map((i) => ({ packId: Number(i.pack_id), quantity: i.quantity })));
    } else {
      const order = await this.db('orders').where({ id: payment.order_id }).first<{ payment_state: PaymentState }>('payment_state');
      if (order.payment_state !== 'paid') await this.refundPayment(payment.order_id, 'The payment came after the order was cancelled');
    }
    return true;
  }

  /** The window was closed or the bank said no. Razorpay is asked first: the money may have gone through after all. */
  async paymentEnded(customerId: number, orderId: number, reason: 'closed' | 'failed'): Promise<OrderView> {
    const order = await this.getMine(customerId, orderId);
    if (order.payment.state !== 'pending') return order;
    if (await this.checkWithRazorpay(orderId)) return this.getMine(customerId, orderId);
    await this.cancel(orderId, { by: 'system', reason: reason === 'closed' ? 'Payment not finished' : 'Payment failed', paymentFailed: true });
    return this.getMine(customerId, orderId);
  }

  /** true when a payment of this order turned out to be paid. */
  private async checkWithRazorpay(orderId: number): Promise<boolean> {
    const open = await this.db('payments').where({ order_id: orderId }).whereIn('status', ['created']).select<PaymentRow[]>('*');
    for (const payment of open) {
      const tries = await this.razorpay.paymentsOf(payment.provider_order_id);
      const good = tries.find((p) => p.status === 'captured' || p.status === 'authorized');
      if (good && (await this.settlePayment(payment, good))) return true;
    }
    return false;
  }

  /** Once a minute: online payments left open too long are finished, one way or the other. */
  private async sweepPayments() {
    if (!this.razorpay.enabled) return;
    const stale = await this.db('orders').where({ payment_state: 'pending' }).where('placed_at', '<', new Date(Date.now() - PAYMENT_WINDOW_MS)).limit(20).pluck<number[]>('id');
    for (const id of stale) {
      if (!(await this.checkWithRazorpay(id))) await this.cancel(id, { by: 'system', reason: 'Payment not finished in time', paymentFailed: true });
    }
  }

  /* ============================================================= cancelling */

  /**
   * Cancels an order: stock goes back, and money paid online is refunded.
   * `from`: the statuses it may be cancelled from. A shopper and a store may cancel until it is packed.
   */
  private async cancel(orderId: number, how: { by: 'shopper' | 'store' | 'support' | 'system'; reason: string; staff?: StaffPrincipal; paymentFailed?: boolean }) {
    const now = new Date();
    const cancelled = await this.db.transaction(async (trx) => {
      const changed = await trx('orders').where({ id: orderId }).whereIn('status', ['placed', 'accepted'])
        .modify((q) => { if (how.paymentFailed) q.where({ payment_state: 'pending' }); })
        .update({ status: 'cancelled', cancelled_at: now, cancel_reason: how.reason, cancelled_by: how.by, ...(how.paymentFailed && { payment_state: 'failed' }) });
      if (!changed) return false;
      const order = await trx('orders').where({ id: orderId }).first<{ store_id: number; coupon_id: number | null }>('store_id', 'coupon_id');
      if (order.coupon_id) await this.coupons.giveBack(trx, order.coupon_id); // the shopper may use the code again
      const items = await trx('order_items').where({ order_id: orderId }).select<{ pack_id: number; quantity: number }[]>('pack_id', 'quantity');
      for (const i of items) await trx('inventory').where({ store_id: order.store_id, pack_id: i.pack_id }).increment('stock', i.quantity); // back on the shelf
      if (how.paymentFailed) await trx('payments').where({ order_id: orderId, status: 'created' }).update({ status: 'failed' });
      await trx('order_events').insert({ order_id: orderId, label: `Cancelled: ${how.reason}`, by_staff_id: how.staff?.id ?? null, by_name: how.staff?.name ?? (how.by === 'shopper' ? 'Shopper' : null), at: now });
      return true;
    });
    if (cancelled && !how.paymentFailed) await this.refundPayment(orderId, 'Order cancelled');
    if (cancelled) await this.replacementCancelled(orderId, how.staff);
    return cancelled;
  }

  /**
   * A free replacement order was cancelled: the shopper still has the problem. The replacement counts as
   * declined (those items can be refunded or replaced again), and its ticket opens again.
   */
  private async replacementCancelled(orderId: number, staff?: StaffPrincipal) {
    const order = await this.db('orders').where({ id: orderId }).first<{ replaces_order_id: number | null; replaces_ticket_id: number | null }>('replaces_order_id', 'replaces_ticket_id');
    if (!order?.replaces_order_id) return;
    const now = new Date();
    const label = `Replacement ${showNumber(orderId)} was cancelled`;
    let reopened = false;
    await this.db.transaction(async (trx) => {
      await trx('refunds').where({ replacement_order_id: orderId }).whereNot('state', 'declined').update({ state: 'declined', reason: 'The replacement was cancelled', decided_at: now, decided_by: staff?.id ?? null, decided_by_name: staff?.name ?? 'ZapKart' });
      await trx('order_events').insert({ order_id: order.replaces_order_id, label, by_staff_id: staff?.id ?? null, by_name: staff?.name ?? null, at: now });
      if (order.replaces_ticket_id) {
        reopened = !!(await trx('tickets').where({ id: order.replaces_ticket_id, status: 'solved' }).update({ status: 'progress', reopened: true, solved_at: null }));
      }
    });
    if (order.replaces_ticket_id) {
      const events = [{ label, at: now, byId: staff?.id ?? null, byName: staff?.name ?? 'ZapKart' }, ...(reopened ? [{ label: 'Opened again', at: now, byId: null, byName: 'ZapKart' }] : [])];
      await this.threads.updateOne({ ticketId: Number(order.replaces_ticket_id) }, { $push: { events: { $each: events } } });
    }
  }

  /** Gives back everything paid online for this order. A cash order has nothing to give back. */
  private async refundPayment(orderId: number, why: string) {
    const paid = await this.db('payments').where({ order_id: orderId, status: 'paid' }).select<PaymentRow[]>('*');
    for (const p of paid) {
      try {
        const refund = await this.razorpay.refund(p.provider_payment_id!, p.amount);
        await this.db.transaction(async (trx) => {
          await trx('payments').where({ id: p.id, status: 'paid' }).update({ status: 'refunded', refund_id: refund.id });
          await trx('orders').where({ id: orderId }).update({ payment_state: 'refunded' });
          // Kept with the other refunds, so the order page and payouts see it too
          const order = await trx('orders').where({ id: orderId }).first<{ item_total: number }>('item_total');
          await trx('refunds').insert({
            order_id: orderId, kind: 'refund', whole: true, amount: p.amount, items_value: order.item_total, state: 'sent',
            asked_by_name: 'ZapKart', asked_at: new Date(), decided_by_name: 'ZapKart', decided_at: new Date(), provider_refund_id: refund.id,
          });
          await trx('order_events').insert({ order_id: orderId, label: `${why}: ₹${p.amount / 100} refunded`, at: new Date() });
        });
      } catch (error) {
        // The order stays "paid" so support sees money still to give back
        this.logger.error(`Refund for ${showNumber(orderId)} failed: ${(error as Error).message}`);
        await this.db('order_events').insert({ order_id: orderId, label: 'Refund failed. Support will send it.', at: new Date() });
      }
    }
  }

  async cancelMine(customerId: number, orderId: number, reason: string): Promise<OrderView> {
    const order = await this.getMine(customerId, orderId);
    if (order.payment.state === 'pending') throw new ConflictException({ code: 'PAYMENT_OPEN', message: 'We’re still checking your payment. Try again in a minute.' });
    if (!(await this.cancel(orderId, { by: 'shopper', reason }))) {
      throw new ConflictException({ code: 'TOO_LATE', status: order.status, message: order.status === 'cancelled' ? 'This order is already cancelled.' : 'Your order is already packed, so it can’t be cancelled now.' });
    }
    return this.getMine(customerId, orderId);
  }

  /* ================================================================== admin */

  private async adminViews(rows: OrderRow[]): Promise<AdminOrderView[]> {
    const views = await this.withItems(rows, this.db, true);
    if (!views.length) return [];
    const ids = rows.map((r) => r.id);
    const [customers, events, payments] = await Promise.all([
      this.db('customers').whereIn('id', [...new Set(rows.map((r) => r.customer_id))])
        .select<{ id: number; first_name: string | null; last_name: string | null; phone: string | null; email: string | null; created_at: Date }[]>('id', 'first_name', 'last_name', 'phone', 'email', 'created_at'),
      this.db('order_events').whereIn('order_id', ids).orderBy(['order_id', 'at', 'id']).select<{ order_id: number; label: string; by_name: string | null; at: Date }[]>('order_id', 'label', 'by_name', 'at'),
      this.db('payments').whereIn('order_id', ids).orderBy('id').select<PaymentRow[]>('*'),
    ]);
    return views.map((v, i) => {
      const id = Number(rows[i].id);
      const c = customers.find((x) => Number(x.id) === Number(rows[i].customer_id));
      return {
        ...v,
        customer: { id: Number(rows[i].customer_id), name: [c?.first_name, c?.last_name].filter(Boolean).join(' ') || 'Shopper', phone: c?.phone ?? null, email: c?.email ?? null, since: iso(c?.created_at ?? null) ?? '' },
        events: events.filter((e) => Number(e.order_id) === id).map((e) => ({ label: e.label, at: iso(e.at)!, by: e.by_name ?? 'ZapKart' })),
        payments: payments.filter((p) => Number(p.order_id) === id).map((p) => ({ providerOrderId: p.provider_order_id, paymentId: p.provider_payment_id, method: p.method, amount: p.amount, status: p.status, refundId: p.refund_id })),
        fixes: v.fixes as AdminFix[],
      };
    });
  }

  /** Orders of the stores this person may see. Orders still waiting for payment, or never paid, are not real orders yet. */
  async adminList(viewer: StaffPrincipal, query: AdminListQuery): Promise<AdminOrderView[]> {
    const since = new Date(Date.now() - query.days * 86_400_000);
    const limit = storeLimit(viewer);
    if (limit && !limit.length) return [];
    const rows = await this.baseQuery().whereNotIn('o.payment_state', ['pending', 'failed'])
      .modify((q) => {
        if (limit) q.whereIn('o.store_id', limit);
        if (query.store) q.where('s.slug', query.store);
        if (query.status === 'active') q.whereNotIn('o.status', ['delivered', 'cancelled']);
        else if (query.status) q.where('o.status', query.status);
        q.where((w) => w.where('o.placed_at', '>=', since).orWhereNotIn('o.status', ['delivered', 'cancelled']));
      })
      .orderBy('o.id', 'desc').limit(1000);
    return this.adminViews(rows);
  }

  async adminGet(viewer: StaffPrincipal, id: number): Promise<AdminOrderView> {
    const row = await this.baseQuery().where('o.id', id).whereNotIn('o.payment_state', ['pending', 'failed']).first();
    // Someone else's store looks the same as a missing order: nothing to learn from guessing numbers
    if (!row || !canSeeStore(viewer, Number(row.store_id))) throw new NotFoundException({ code: 'NO_ORDER', message: 'We can’t find this order.' });
    return (await this.adminViews([row]))[0];
  }

  async move(viewer: StaffPrincipal, id: number, body: MoveOrder): Promise<AdminOrderView> {
    const order = await this.adminGet(viewer, id);
    const need = body.to === 'cancelled' ? 'orders.cancel' : 'orders.pack';
    if (!viewer.permissions.has(need)) throw new ForbiddenException({ code: 'NOT_ALLOWED', message: 'Your role can’t do this.' });
    const storeId = (await this.db('orders').where({ id }).first<{ store_id: number }>('store_id')).store_id;
    const number = showNumber(id);

    if (body.to === 'cancelled') {
      const by = viewer.role.scope === 'all' ? 'support' : 'store';
      if (!(await this.cancel(id, { by, reason: body.reason!, staff: viewer }))) this.moved(order.status);
      await this.activity.log({ by: viewer, area: 'orders', text: `Cancelled ${number}: ${body.reason!.toLowerCase()}`, storeId, target: { type: 'order', id } });
      return this.adminGet(viewer, id);
    }

    const now = new Date();
    const done = await this.db.transaction(async (trx) => {
      const changed = await trx('orders').where({ id, status: before[body.to as keyof typeof before] }).update({
        status: body.to, [`${body.to}_at`]: now,
        ...(body.to === 'out_for_delivery' && { rider_name: body.riderName, rider_phone: body.riderPhone ?? null }),
      });
      if (!changed) return false;
      // Cash is collected at the door
      if (body.to === 'delivered') await trx('orders').where({ id, payment_state: 'due' }).update({ payment_state: 'paid', paid_at: now });
      const label = body.to === 'out_for_delivery' ? `Handed to ${body.riderName}` : `${stepWords[body.to]}`;
      await trx('order_events').insert({ order_id: id, label, by_staff_id: viewer.id, by_name: viewer.name, at: now });
      return true;
    });
    if (!done) this.moved(order.status);
    await this.activity.log({ by: viewer, area: 'orders', text: `${body.to === 'out_for_delivery' ? `Handed ${number} to ${body.riderName}` : `${stepWords[body.to]} ${number}`}`, storeId, target: { type: 'order', id } });
    return this.adminGet(viewer, id);
  }

  /** Someone else moved it first (or it was never at the right step). */
  private moved(was: OrderStatus): never {
    throw new ConflictException({ code: 'ORDER_MOVED', message: `This order changed meanwhile. It was ${statusWords[was]} when you opened it. Reload to see it now.` });
  }
}
