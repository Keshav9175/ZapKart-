import { couponOff } from './offers';
import type { Bill, BillRules, CartLine, Coupon, Pack, Product } from './types';

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const inrPaise = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1450 → "₹1,450", 13.8 → "₹13.80" (paise always shown as two digits) */
export const rupees = (amount: number) => `₹${(Number.isInteger(Math.round(amount * 100) / 100) ? inr : inrPaise).format(amount)}`;

/** Whole-number discount, rounded down so the shop never overstates a saving. */
export const discountPercent = (price: number, mrp: number) => (mrp > price ? Math.floor(((mrp - price) / mrp) * 100) : 0);

/** "₹5.8 / 100 ml", so different pack sizes can be compared. */
export function unitPrice({ price, quantity, unit }: Pack): string {
  const per = unit === 'pc' ? price / quantity : (price / quantity) * 100;
  return `${rupees(Math.round(per * 10) / 10)} / ${unit === 'pc' ? 'piece' : `100 ${unit}`}`;
}

export const isSoldOut = (product: Product) => product.packs.every((p) => p.stock === 0);

/** First pack that can be bought, or the first one when everything is sold out. */
export const defaultPack = (product: Product) => product.packs.find((p) => p.stock > 0) ?? product.packs[0];

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Pass the coupon only when couponProblem finds nothing wrong with it. */
export function computeBill(lines: CartLine[], rules: BillRules, coupon?: Coupon): Bill {
  const sum = (pick: (l: CartLine) => number) => lines.reduce((total, l) => total + pick(l) * l.quantity, 0);
  const itemTotal = sum((l) => l.pack.price);
  const mrpTotal = sum((l) => l.pack.mrp);
  const empty = lines.length === 0;
  const delivery = empty || itemTotal >= rules.freeDeliveryFrom ? 0 : rules.deliveryFee;
  const handling = empty ? 0 : rules.handlingFee;
  const off = coupon && !empty ? couponOff(coupon, lines.map((l) => ({ categoryId: l.product.categoryId, amount: l.pack.price * l.quantity })), delivery) : 0;
  return {
    count: sum(() => 1),
    mrpTotal,
    itemTotal,
    savings: mrpTotal - itemTotal,
    delivery,
    handling,
    couponOff: off,
    total: itemTotal + delivery + handling - off,
    toFreeDelivery: off && coupon?.off === 'delivery' ? 0 : Math.max(0, rules.freeDeliveryFrom - itemTotal),
  };
}
