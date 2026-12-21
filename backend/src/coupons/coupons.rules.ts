/**
 * What a coupon takes off, and why it can't be used. The same rules, in the same words, as the website's
 * cart (frontend/web/src/zapkart/store/offers.ts), so the cart and the server always agree. Money in paise.
 */

export interface CouponRule {
  kind: 'amount' | 'percent' | 'delivery';
  amount: number | null;
  percent: number | null;
  upTo: number | null;
  minOrder: number;
  startsAt: Date;
  endsAt: Date;
  totalUses: number | null;
  used: number;
  perShopper: number | null;
  newOnly: boolean;
  paused: boolean;
  /** Database ids. Empty = everywhere. */
  storeIds: number[];
  categoryIds: number[];
}

/** One line of the cart: its category and what it costs (price × quantity). */
export interface CouponLine {
  categoryId: number;
  amount: number;
}

export interface CouponContext {
  lines: CouponLine[];
  storeId: number;
  /** Delivery fee before the coupon. 0 when delivery is free already. */
  deliveryFee: number;
  now: Date;
  newShopper: boolean;
  usedByShopper: number;
  storeName: (id: number) => string;
  categoryName: (id: number) => string;
}

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const sum = (lines: CouponLine[]) => lines.reduce((n, l) => n + l.amount, 0);
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;

/** Only the lines the coupon works on. */
export const couponLines = <T extends CouponLine>(c: CouponRule, lines: T[]) => (c.categoryIds.length ? lines.filter((l) => c.categoryIds.includes(l.categoryId)) : lines);

/** Paise taken off. Never more than the items it works on, or than the delivery fee. */
export function couponOff(c: CouponRule, lines: CouponLine[], deliveryFee: number): number {
  if (c.kind === 'delivery') return deliveryFee;
  const base = sum(couponLines(c, lines));
  // The website works in whole rupees: a percent is rounded to the rupee, the same way here
  const off = c.kind === 'amount' ? c.amount! : Math.min(c.upTo!, Math.round(((base / 100) * c.percent!) / 100) * 100);
  return Math.min(base, off);
}

/** Why the coupon can't be used on this order, in words for the shopper. undefined when it works. */
export function couponProblem(c: CouponRule, at: CouponContext): string | undefined {
  if (c.endsAt <= at.now) return `This code ended on ${day.format(c.endsAt)}.`;
  if (c.totalUses !== null && c.used >= c.totalUses) return 'This code has been fully used.';
  if (c.paused) return 'This code can’t be used right now.';
  if (c.startsAt > at.now) return `This code starts on ${day.format(c.startsAt)}.`;
  if (c.newOnly && !at.newShopper) return 'This code is only for new shoppers.';
  if (c.perShopper !== null && at.usedByShopper >= c.perShopper) return 'You have already used this code.';
  if (c.storeIds.length && !c.storeIds.includes(at.storeId)) return `This code only works at ${list(c.storeIds.map(at.storeName))}.`;
  if (couponLines(c, at.lines).length === 0) return c.categoryIds.length ? `This code only works on ${list(c.categoryIds.map(at.categoryName))}.` : 'Add an item to use this code.';
  const short = c.minOrder - sum(at.lines);
  if (short > 0) return `Add ${rupees(short)} more to use this code.`;
  if (c.kind === 'delivery' && at.deliveryFee === 0) return 'Your delivery is already free.';
  return undefined;
}
