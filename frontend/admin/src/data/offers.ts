/** Rules for offers. What a code does lives in the shared library, next to the website cart. */
import { coupons } from '@/data/offers';
import { couponItems, couponOff, couponProblem, plural, rupees, type BadgeProps } from '@/zapkart';
import { dayOf, timeOf } from './clock';
import { past } from './seed';
import type { CatalogProduct, Offer, OfferStatus, Order, OrderCoupon, OrderLine, PlatformSettings } from './types';

/** The design's sample offers. Only the sample support tickets use them now; the Offers pages load real ones from the API. */
export const initialOffers: Offer[] = coupons.map((c, i) => ({ ...c, id: `OF-${101 + i}`, used: undefined }));

/* ----------------------------------------------------------------- Status */

export const offerStatusInfo: Record<OfferStatus, { label: string; tone: BadgeProps['tone'] }> = {
  live: { label: 'Live', tone: 'success' },
  scheduled: { label: 'Scheduled', tone: 'primary' },
  paused: { label: 'Paused', tone: 'warning' },
  ended: { label: 'Ended', tone: 'neutral' },
};

export const isUsedUp = (o: Offer, uses: number) => o.totalUses !== undefined && uses >= o.totalUses;
export function offerStatus(o: Offer, uses: number, now: number): OfferStatus {
  if (o.endsAt <= now || isUsedUp(o, uses)) return 'ended';
  if (o.paused) return 'paused';
  return o.startsAt > now ? 'scheduled' : 'live';
}

/* ----------------------------------------------------------------- Numbers */

/** One order that used a code. */
export interface OfferUse {
  orderId: string;
  customerId: string;
  storeId: string;
  at: number;
  off: number;
  total: number;
}

/** Every order that used a code, newest first. A cancelled order gives its use back. */
export function usesByCode(orders: Order[], totalOf: (o: Order) => number): Record<string, OfferUse[]> {
  const changed = new Set(orders.map((o) => o.id));
  const out: Record<string, OfferUse[]> = {};
  const add = (code: string, use: OfferUse) => { (out[code] ??= []).push(use); };
  orders.forEach((o) => { if (o.coupon && o.status !== 'cancelled') add(o.coupon.code, { orderId: o.id, customerId: o.customerId, storeId: o.storeId, at: o.placedAt, off: o.coupon.off, total: totalOf(o) }); });
  past.orders.forEach((o) => { if (o.coupon && !changed.has(o.id)) add(o.coupon.code, { orderId: o.id, customerId: o.customerId, storeId: o.storeId, at: o.placedAt, off: o.coupon.off, total: o.total }); });
  Object.values(out).forEach((list) => list.sort((a, b) => b.at - a.at));
  return out;
}

/** "1 Dec, 6:00 pm" without the time when it starts or ends with the day. */
export const offerMoment = (at: number) => { const d = new Date(at); return (d.getHours() === 0 && d.getMinutes() === 0) || (d.getHours() === 23 && d.getMinutes() === 59) ? dayOf(at) : `${dayOf(at)}, ${timeOf(at)}`; };
export const offerDates = (o: Offer) => `${offerMoment(o.startsAt)} – ${offerMoment(o.endsAt)}`;
/** "255 of 2,500" */
export const usesText = (o: Offer, uses: number) => `${uses.toLocaleString('en-IN')}${o.totalUses === undefined ? '' : ` of ${o.totalUses.toLocaleString('en-IN')}`}`;

/* ------------------------------------------------------------------- Form */

export const blankOffer = (): Offer => ({ id: '', code: '', off: { percent: 10, upTo: 50 }, minOrder: 99, startsAt: new Date().setHours(24, 0, 0, 0), endsAt: new Date().setHours(24 * 8 - 1, 59, 0, 0), perShopper: 1 });

export type OfferErrors = Partial<Record<'code' | 'percent' | 'upTo' | 'amount' | 'minOrder' | 'starts' | 'ends' | 'totalUses' | 'perShopper' | 'stores' | 'categories', string>>;

/** `uses` is how many orders used it so far. `some` says where only chosen stores or categories count. */
export function offerErrors(d: Offer, all: Offer[], uses: number, now: number, some: { stores: boolean; categories: boolean }): OfferErrors {
  const e: OfferErrors = {};
  if (!/^[A-Z0-9]{4,15}$/.test(d.code)) e.code = 'Use 4 to 15 letters and numbers.';
  else if (all.some((o) => o.id !== d.id && o.code === d.code)) e.code = 'This code is taken. Choose another one.';
  if (typeof d.off === 'object') {
    if (!(d.off.percent >= 1 && d.off.percent <= 90)) e.percent = 'Between 1 and 90.';
    if (!(d.off.upTo > 0)) e.upTo = 'Add an amount.';
  } else if (d.off !== 'delivery') {
    if (!(d.off > 0)) e.amount = 'Add an amount.';
    else if (d.minOrder < d.off) e.minOrder = `At least ${rupees(d.off)}, the same as the discount.`;
  }
  if (d.startsAt < now && d.startsAt !== all.find((o) => o.id === d.id)?.startsAt) e.starts = 'Choose a time from now on.';
  if (d.endsAt <= d.startsAt) e.ends = 'It has to end after it starts.';
  else if (d.endsAt <= now) e.ends = 'This time has passed.';
  if (d.totalUses === 0) e.totalUses = 'Leave it empty for no limit.';
  else if (d.totalUses !== undefined && d.totalUses < uses) e.totalUses = `It was used ${plural(uses, 'time')} already.`;
  if (d.perShopper === 0) e.perShopper = 'Leave it empty for no limit.';
  if (some.stores && !d.storeIds?.length) e.stores = 'Choose at least one store.';
  if (some.categories && !d.categoryIds?.length) e.categories = 'Choose at least one category.';
  return e;
}

/* ------------------------------------------------------------ Sample orders */

/** The coupon an order would keep, or nothing when the code does not fit it. */
export function couponFor(o: Order, offer: Offer, products: CatalogProduct[], settings: PlatformSettings): OrderCoupon | undefined {
  const priced = o.lines.map((l) => { const p = products.find((x) => x.id === l.productId); return { categoryId: p?.categoryId ?? '', amount: (l.price ?? 0) * l.quantity, key: `${l.productId}/${l.packId}` }; });
  const items = priced.reduce((n, i) => n + i.amount, 0);
  const deliveryFee = items >= settings.freeDeliveryFrom ? 0 : settings.deliveryFee;
  const name = (id: string) => id;
  if (couponProblem(offer, { items: priced, storeId: o.storeId, deliveryFee, now: o.placedAt, newShopper: false, storeName: name, categoryName: name })) return undefined;
  return { code: offer.code, off: couponOff(offer, priced, deliveryFee), delivery: offer.off === 'delivery' || undefined, on: offer.categoryIds?.length ? couponItems(offer, priced).map((i) => i.key) : undefined };
}

export const lineKey = (l: OrderLine) => `${l.productId}/${l.packId}`;
