/** Coupon rules. The website cart and the admin dashboard both use these, so a code always means the same thing. */
import { rupees } from './format';
import type { Coupon } from './types';

/** An item, or a group of items, in a cart or an order. */
export interface CouponItemAmount {
  categoryId: string;
  amount: number;
}

export interface CouponCheck {
  items: CouponItemAmount[];
  storeId: string;
  /** Delivery fee on this order before the coupon. 0 when delivery is free already. */
  deliveryFee: number;
  now: number;
  /** true: never ordered before · false: has · undefined: not logged in. */
  newShopper?: boolean;
  /** How often this shopper used the code. */
  usedByShopper?: number;
  storeName: (id: string) => string;
  categoryName: (id: string) => string;
}

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const sum = (items: CouponItemAmount[]) => items.reduce((n, i) => n + i.amount, 0);

/** "10% off, up to ₹50" */
export const couponTitle = (c: Pick<Coupon, 'off'>) =>
  c.off === 'delivery' ? 'Free delivery' : typeof c.off === 'number' ? `${rupees(c.off)} off` : `${c.off.percent}% off, up to ${rupees(c.off.upTo)}`;

/** Only the items the coupon works on. */
export const couponItems = <T extends { categoryId: string }>(c: Coupon, items: T[]) => (c.categoryIds?.length ? items.filter((i) => c.categoryIds!.includes(i.categoryId)) : items);

/** "On orders from ₹149 · Dairy & eggs" */
export const couponTerms = (c: Coupon, categoryName: (id: string) => string) =>
  [c.minOrder ? `On orders from ${rupees(c.minOrder)}` : 'On any order', c.categoryIds?.length ? list(c.categoryIds.map(categoryName)) : '', c.newOnly ? 'New shoppers' : ''].filter(Boolean).join(' · ');

/** Rupees taken off. Never more than the items it works on, or than the delivery fee. */
export function couponOff(c: Coupon, items: CouponItemAmount[], deliveryFee: number): number {
  if (c.off === 'delivery') return deliveryFee;
  const base = sum(couponItems(c, items));
  return Math.min(base, typeof c.off === 'number' ? c.off : Math.min(c.off.upTo, Math.round((base * c.off.percent) / 100)));
}

/** Why a coupon can't be used right now, in words for the shopper. Nothing when it works. */
export function couponProblem(c: Coupon | undefined, at: CouponCheck): string | undefined {
  if (!c) return 'This code doesn’t work. Check the spelling.';
  if (c.endsAt <= at.now) return `This code ended on ${day.format(c.endsAt)}.`;
  if (c.totalUses !== undefined && (c.used ?? 0) >= c.totalUses) return 'This code has been fully used.';
  if (c.paused) return 'This code can’t be used right now.';
  if (c.startsAt > at.now) return `This code starts on ${day.format(c.startsAt)}.`;
  if (c.newOnly && at.newShopper !== true) return at.newShopper === undefined ? 'This code is for new shoppers. Sign up to use it.' : 'This code is only for new shoppers.';
  if (c.perShopper !== undefined && (at.usedByShopper ?? 0) >= c.perShopper) return 'You have already used this code.';
  if (c.storeIds?.length && !c.storeIds.includes(at.storeId)) return `This code only works at ${list(c.storeIds.map(at.storeName))}.`;
  if (couponItems(c, at.items).length === 0) return c.categoryIds?.length ? `This code only works on ${list(c.categoryIds.map(at.categoryName))}.` : 'Add an item to use this code.';
  const short = c.minOrder - sum(at.items);
  if (short > 0) return `Add ${rupees(short)} more to use this code.`;
  if (c.off === 'delivery' && at.deliveryFee === 0) return 'Your delivery is already free.';
  return undefined;
}

/** Coupons worth showing in the cart: running now, for this store and this shopper. The rest only work when typed. */
export const shownCoupons = (coupons: Coupon[], at: Pick<CouponCheck, 'now' | 'storeId' | 'newShopper'>) =>
  coupons.filter((c) => !c.hidden && !c.paused && c.startsAt <= at.now && c.endsAt > at.now && (c.totalUses === undefined || (c.used ?? 0) < c.totalUses)
    && (!c.storeIds?.length || c.storeIds.includes(at.storeId)) && (!c.newOnly || at.newShopper === true));
