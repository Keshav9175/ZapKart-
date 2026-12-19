/** Small rules for the order pages. The admin dashboard uses the same ones. */
import type { OrderFix, PlacedOrder } from '@/checkout/orders';
import { plural, rupees, type BadgeTone, type CartLine, type PaymentWay } from '@/zapkart';
import { isActive, type OrderStatus } from './account';
import { coupons, TODAY } from './offers';
import { findProduct } from './shop';

type Line = { productId: string; packId: string; quantity: number };
const same = (a: Line, b: Line) => a.productId === b.productId && a.packId === b.packId;

/* ------------------------------------------------------------------- Time */

/** Sample orders live on the sample morning. New ones use the real clock. */
const nowFor = (at: number) => (at > TODAY ? Date.now() : TODAY);
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** "11:20 am" */
export const timeOf = (at: number) => clock.format(at).toLowerCase();
/** "Today" · "Yesterday" · "13 Dec" */
export function dayOf(at: number): string {
  const days = Math.round((new Date(nowFor(at)).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : date.format(at);
}
/** "Today, 11:20 am" */
export const when = (at: number) => `${dayOf(at)}, ${timeOf(at)}`;

/* ------------------------------------------------------------------ Orders */

/** The shopper can cancel until the order is packed. */
export const canCancel = (o: PlacedOrder) => !o.checking && (o.status === 'placed' || o.status === 'accepted');

const dueAt = (o: PlacedOrder) => o.placedAt + o.etaMinutes * 60_000;
export const isLate = (o: PlacedOrder) => isActive(o) && !o.checking && nowFor(o.placedAt) > dueAt(o);
/** "11:45 am". A late order gets a new time. */
export const arrivesBy = (o: PlacedOrder) => timeOf(isLate(o) ? nowFor(o.placedAt) + 5 * 60_000 : dueAt(o));

export const orderSteps: { status: OrderStatus; label: string }[] = [
  { status: 'placed', label: 'Placed' },
  { status: 'accepted', label: 'Accepted' },
  { status: 'packed', label: 'Packed' },
  { status: 'out_for_delivery', label: 'On the way' },
  { status: 'delivered', label: 'Delivered' },
];

export interface Label { label: string; tone: BadgeTone }
export function orderLabel(o: PlacedOrder): Label {
  if (o.checking) return { label: 'Checking payment', tone: 'warning' };
  if (o.unpaid) return { label: 'Payment failed', tone: 'danger' };
  if (o.status === 'cancelled') return { label: 'Cancelled', tone: 'neutral' };
  return { label: orderSteps.find((s) => s.status === o.status)!.label, tone: o.status === 'delivered' ? 'success' : 'primary' };
}

/** Second badge: late, or what was given back. */
export function orderNote(o: PlacedOrder): Label | undefined {
  if (isLate(o)) return { label: 'Running late', tone: 'warning' };
  const fixes = (o.fixes ?? []).filter((f) => f.state !== 'declined');
  const last = fixes[fixes.length - 1];
  if (!last) return undefined;
  const refund = last.kind === 'refund';
  if (last.state === 'checking') return { label: refund ? 'Refund asked' : 'Replacement asked', tone: 'warning' };
  if (!refund) return { label: last.state === 'sent' ? 'Replacement on the way' : 'Item replaced', tone: 'outline' };
  return { label: last.whole ? 'Refunded' : 'Part refunded', tone: 'outline' };
}

export const itemsIn = (lines: { quantity: number }[]) => plural(lines.reduce((n, l) => n + l.quantity, 0), 'item');

/** The line as it was bought, with the photo the product has now. */
export function boughtLine(l: PlacedOrder['lines'][number]): CartLine {
  const product = findProduct(l.productId);
  const pack = { id: l.packId, label: l.pack, quantity: 1, unit: 'pc' as const, price: l.price, mrp: l.mrp, stock: 0 };
  return { product: product ?? { id: l.productId, name: l.name, categoryId: '', subcategory: '', packs: [pack], rating: 0, ratingCount: 0, description: '', highlights: [], facts: [] }, pack, quantity: l.quantity };
}

/* ------------------------------------------------- Refunds and replacements */

/** Units of this item that were not refunded or replaced yet. */
export const leftOf = (o: PlacedOrder, line: Line) =>
  (o.fixes ?? []).filter((f) => f.state !== 'declined').reduce((n, f) => (f.whole ? 0 : n - f.lines.filter((l) => same(l, line)).reduce((m, l) => m + l.quantity, 0)), line.quantity);

/** What the shopper paid for these items: their price, less their share of the coupon. */
export function refundValue(o: PlacedOrder, lines: Line[]): number {
  const value = (list: Line[]) => list.reduce((n, l) => n + (o.lines.find((x) => same(x, l))?.price ?? 0) * l.quantity, 0);
  const coupon = coupons.find((c) => c.code === o.coupon);
  if (!o.bill.couponOff || coupon?.off === 'delivery') return value(lines);
  const counts = (l: Line) => !coupon?.categoryIds?.length || coupon.categoryIds.includes(findProduct(l.productId)?.categoryId ?? '');
  const all = value(o.lines.filter(counts));
  return value(lines) - (all ? Math.round((o.bill.couponOff * value(lines.filter(counts))) / all) : 0);
}

export const moneyGoesTo: Record<PaymentWay, string> = { upi: 'your UPI account', card: 'your card', netbanking: 'your bank account', cod: 'your UPI account' };

/** One title, badge and line for a refund or a replacement. */
export function fixText(o: PlacedOrder, f: OrderFix): { title: string; badge: Label; text: string } {
  const names = f.whole ? 'Whole order' : f.lines.map((l) => `${o.lines.find((x) => same(x, l))?.name ?? 'Item'}${l.quantity > 1 ? ` × ${l.quantity}` : ''}`).join(', ');
  const to = f.upi ?? moneyGoesTo[o.payment];
  if (f.kind === 'refund') {
    const title = `Refund of ${rupees(f.amount)}`;
    if (f.state === 'checking') return { title, badge: { label: 'We’re checking it', tone: 'warning' }, text: `${names}. Goes to ${to}.` };
    if (f.state === 'declined') return { title, badge: { label: 'Not approved', tone: 'neutral' }, text: names };
    if (f.state === 'sent') return { title, badge: { label: 'Sent', tone: 'primary' }, text: `${names}. Sent to ${to}, ${when(f.askedAt)}. Banks take 1 to 3 days.` };
    return { title, badge: { label: 'Refunded', tone: 'success' }, text: `${names}. Sent to ${to}, ${when(f.doneAt ?? f.askedAt)}.` };
  }
  const title = 'Free replacement';
  if (f.state === 'checking') return { title, badge: { label: 'We’re checking it', tone: 'warning' }, text: names };
  if (f.state === 'declined') return { title, badge: { label: 'Not approved', tone: 'neutral' }, text: names };
  if (f.state === 'sent') return { title, badge: { label: 'On the way', tone: 'primary' }, text: names };
  return { title, badge: { label: 'Delivered', tone: 'success' }, text: `${names}. Delivered ${when(f.doneAt ?? f.askedAt)}.` };
}

/** "name@bank" */
export const upiError = (upi: string) => (!upi.trim() ? 'Enter your UPI ID' : /^[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}$/i.test(upi.trim()) ? '' : 'Enter a UPI ID like name@bank');
