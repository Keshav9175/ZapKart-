/** Rules for support tickets, refunds and replacements. One place, used by orders and tickets alike. */
import { Clock3, CreditCard, MessageCircleQuestion, PackageMinus, PackageX, Shuffle } from 'lucide-react';
import { plural, rupees, type IconType, type StatusProps } from '@/zapkart';
import { HOUR, MINUTE } from './clock';
import { isActive, lineInfo, orderTotal } from './rules';
import type { CatalogProduct, Fix, Inventory, Order, OrderLine, PlatformSettings, ProblemType, StoreRecord, Ticket, TicketStatus } from './types';

/* ----------------------------------------------------------------- Tickets */

export const problemInfo: Record<ProblemType, { label: string; icon: IconType; /** Asks which items. */ items?: boolean }> = {
  missing: { label: 'Missing item', icon: PackageMinus, items: true },
  wrong: { label: 'Wrong item', icon: Shuffle, items: true },
  damaged: { label: 'Damaged or not fresh', icon: PackageX, items: true },
  late: { label: 'Late order', icon: Clock3 },
  payment: { label: 'Payment problem', icon: CreditCard },
  other: { label: 'Something else', icon: MessageCircleQuestion },
};
export const problemTypes = Object.keys(problemInfo) as ProblemType[];

export const ticketStatusInfo: Record<TicketStatus, { label: string; tone: StatusProps['tone'] }> = {
  new: { label: 'New', tone: 'warning' },
  progress: { label: 'In progress', tone: 'primary' },
  waiting: { label: 'Waiting for shopper', tone: 'neutral' },
  solved: { label: 'Solved', tone: 'success' },
};

export const isOpen = (t: Ticket) => t.status !== 'solved';

/** An order still on its way needs the fastest answer. */
export const speedOf = (order?: Order): Ticket['speed'] => (!order || order.status === 'cancelled' ? 'other' : isActive(order) ? 'moving' : 'delivered');

/** When the shopper should have our reply. Nothing when nobody is waiting for us. */
export function replyDue(t: Ticket, s: PlatformSettings): number | undefined {
  if (!isOpen(t) || t.waitingSince === undefined) return undefined;
  return t.waitingSince + { moving: s.replyMoving * MINUTE, delivered: s.replyDelivered * MINUTE, other: s.replyOther * HOUR }[t.speed];
}
export const isReplyLate = (t: Ticket, now: number, s: PlatformSettings) => { const due = replyDue(t, s); return due !== undefined && now >= due; };

/** Most urgent first. Tickets that wait for nobody come after the ones that do, newest first. */
export const urgency = (t: Ticket, s: PlatformSettings) => replyDue(t, s) ?? 1e14 - (t.solvedAt ?? t.createdAt);

export const openTicketOf = (tickets: Ticket[], orderId: string) => tickets.find((t) => t.orderId === orderId && isOpen(t));

/* ---------------------------------------------- Refunds and replacements */

/** What was given or is about to be. A declined one frees its items again. */
const counted = (o: Order) => (o.fixes ?? []).filter((f) => f.state !== 'declined');
export const waitingFix = (o: Order) => o.fixes?.find((f) => f.state === 'waiting');
export const givenSoFar = (o: Order) => counted(o).reduce((n, f) => n + f.amount, 0);

const same = (a: OrderLine, b: OrderLine) => a.productId === b.productId && a.packId === b.packId;
/** How an item of the order was already made good. */
export function fixedOf(o: Order, line: OrderLine) {
  const of = (kind: Fix['kind']) => counted(o).filter((f) => f.kind === kind).flatMap((f) => f.lines).filter((l) => same(l, line)).reduce((n, l) => n + l.quantity, 0);
  const refunded = of('refund'), replaced = of('replacement');
  return { refunded, replaced, left: line.quantity - refunded - replaced };
}
export const leftLines = (o: Order): OrderLine[] => o.lines.map((l) => ({ ...l, quantity: fixedOf(o, l).left })).filter((l) => l.quantity > 0);

export const valueOf = (lines: OrderLine[], products: CatalogProduct[]) => lines.reduce((n, l) => n + (l.price ?? products.find((p) => p.id === l.productId)?.packs.find((k) => k.id === l.packId)?.price ?? 0) * l.quantity, 0);

/**
 * The part of the coupon that belongs to these items, shared by price. Counted together with earlier refunds,
 * so several small refunds never add up to more than the shopper paid.
 */
export function couponShare(o: Order, lines: OrderLine[], products: CatalogProduct[]): number {
  const c = o.coupon;
  if (!c || c.delivery) return 0;
  const on = (list: OrderLine[]) => valueOf(list.filter((l) => !c.on || c.on.includes(`${l.productId}/${l.packId}`)), products);
  const all = on(o.lines);
  const before = on(counted(o).filter((f) => f.kind === 'refund').flatMap((f) => f.lines));
  const part = (value: number) => Math.round((c.off * value) / all);
  return all ? part(before + on(lines)) - part(before) : 0;
}

/** Chosen items give back what the shopper paid for them. The whole order gives back delivery and handling too. */
export function refundAmount(o: Order, lines: OrderLine[], whole: boolean, products: CatalogProduct[], settings: PlatformSettings) {
  const back = whole ? leftLines(o) : lines;
  const items = valueOf(back, products);
  const coupon = couponShare(o, back, products);
  if (!whole) return { items, coupon, delivery: 0, handling: 0, total: items - coupon };
  const bill = orderTotal(o, products, settings);
  // A free delivery coupon paid the fee, so there is no fee to give back
  const delivery = bill.delivery - (o.coupon?.delivery ? o.coupon.off : 0);
  return { items, coupon, delivery, handling: bill.handling, total: items - coupon + delivery + bill.handling };
}

/** Something can be given back: it was paid, it is finished, and no request is waiting. */
export const canGiveBack = (o: Order) =>
  !o.replaces && !isActive(o) && !waitingFix(o) && leftLines(o).length > 0 && ['paid', 'part-refunded', 'refund-requested'].includes(o.payment.state);
/** A cancelled order has nothing to replace. */
export const canReplace = (o: Order) => canGiveBack(o) && o.status === 'delivered';

/** Refunds and replacements on one order count together. */
export const overLimit = (o: Order, amount: number, settings: PlatformSettings) => givenSoFar(o) + amount > settings.refundLimit;

/** This item can't be sent again: the store has none left, or hides it. */
/**
 * Out of stock at the order's store? No stock row means we don't know (roles without inventory.view don't load stock):
 * then the button stays on and the server, which always checks stock, answers OUT_OF_STOCK if there is none.
 */
export const isGone = (o: Order, l: OrderLine, inventory: Inventory) => { const r = inventory[o.storeId]?.[`${l.productId}/${l.packId}`]; return !!r && (r.hidden || r.stock < l.quantity); };

/** Why a replacement can't go out, if it can't. */
export function replaceProblem(o: Order, lines: OrderLine[], inventory: Inventory, products: CatalogProduct[], store?: StoreRecord): string | undefined {
  if (store?.status !== 'open') return `${store?.name ?? 'The store'} is inactive`;
  const gone = lines.filter((l) => isGone(o, l, inventory));
  return gone.length ? `${gone.map((l) => products.find((p) => p.id === l.productId)?.name ?? 'An item').join(', ')} ${gone.length > 1 ? 'are' : 'is'} out of stock` : undefined;
}

/** Payment state that matches what was given back. */
export function settle(o: Order): Order {
  const done = counted(o).filter((f) => f.state === 'done');
  const refunds = done.filter((f) => f.kind === 'refund');
  const waiting = waitingFix(o)?.kind === 'refund';
  const all = refunds.length > 0 && refunds.length === done.length && (refunds.some((f) => f.whole) || leftLines(o).length === 0);
  const was = o.payment.state;
  const state = waiting ? 'refund-requested' : o.status === 'cancelled' ? (all ? 'refunded' : was) : all ? 'refunded' : refunds.length ? 'part-refunded' : was === 'refund-requested' || was === 'part-refunded' ? 'paid' : was;
  return { ...o, payment: { ...o.payment, state } };
}

const unitsOf = (f: Fix) => plural(f.lines.reduce((n, l) => n + l.quantity, 0), 'item');
/** One line for the order history, the ticket history and the activity log. */
export function fixText(f: Fix): string {
  const what = f.kind === 'refund' ? `${rupees(f.amount)}${f.whole ? '' : ` for ${unitsOf(f)}`}` : `${unitsOf(f)} worth ${rupees(f.amount)}`;
  if (f.state === 'waiting') return f.kind === 'refund' ? `Asked to refund ${what}` : `Asked to replace ${what}`;
  if (f.state === 'declined') return f.orderId ? `Replacement ${f.orderId} was cancelled` : `Declined the ${f.kind} of ${rupees(f.amount)}${f.reason ? `: ${f.reason.toLowerCase()}` : ''}`;
  return f.kind === 'refund' ? `Refunded ${what}` : `Sent a replacement for ${unitsOf(f)}${f.orderId ? `, ${f.orderId}` : ''}`;
}
export const fixNames = (f: Fix, o: Order, products: CatalogProduct[]) => (f.whole && f.kind === 'refund' ? 'Whole order' : lineInfo({ ...o, lines: f.lines }, products).map((l) => `${l.product.name}${l.quantity > 1 ? ` × ${l.quantity}` : ''}`).join(', '));
export const fixStateInfo = (f: Fix) => (f.state === 'waiting' ? { label: 'Needs approval', tone: 'warning' as const } : f.state === 'declined' ? { label: f.orderId ? 'Cancelled' : 'Declined', tone: 'neutral' as const } : { label: f.kind === 'refund' ? 'Refunded' : 'Sent', tone: 'success' as const });

/** Where the money goes back to. */
export const refundTo = (o: Order) => ({ UPI: 'UPI account', Card: 'card', Netbanking: 'bank account', 'Cash on delivery': 'UPI account' })[o.payment.method];
