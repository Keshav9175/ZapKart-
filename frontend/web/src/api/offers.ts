import type { Coupon } from '@/zapkart/store/types';
import { api } from './client';

/* What the API sends. Money in paise (₹1 = 100 paise), dates as ISO text. */

export interface ApiCoupon {
  code: string;
  kind: 'amount' | 'percent' | 'delivery';
  amount: number | null;
  percent: number | null;
  upTo: number | null;
  minOrder: number;
  startsAt: string;
  endsAt: string;
  totalUses: number | null;
  used: number;
  perShopper: number | null;
  newOnly: boolean;
  storeIds: string[];
  categoryIds: string[];
  hidden: boolean;
  paused: boolean;
}

const rupees = (paise: number | null) => (paise ?? 0) / 100;

/** API shape → the design's Coupon (rupees, times in milliseconds, "not set" as undefined). */
export const toCoupon = (c: ApiCoupon): Coupon => ({
  code: c.code,
  off: c.kind === 'delivery' ? 'delivery' : c.kind === 'percent' ? { percent: c.percent ?? 0, upTo: rupees(c.upTo) } : rupees(c.amount),
  minOrder: rupees(c.minOrder),
  startsAt: Date.parse(c.startsAt),
  endsAt: Date.parse(c.endsAt),
  totalUses: c.totalUses ?? undefined,
  used: c.used,
  perShopper: c.perShopper ?? undefined,
  newOnly: c.newOnly || undefined,
  storeIds: c.storeIds.length ? c.storeIds : undefined,
  categoryIds: c.categoryIds.length ? c.categoryIds : undefined,
  hidden: c.hidden || undefined,
  paused: c.paused || undefined,
});

/** Offers running now or later, not hidden. The cart's list. */
export const getCoupons = () => api<{ coupons: ApiCoupon[] }>('/coupons').then((r) => r.coupons.map(toCoupon));

/** One code the shopper typed, hidden ones too. 404 NO_COUPON when there is no such code. */
export const getCoupon = (code: string) => api<ApiCoupon>(`/coupons/${encodeURIComponent(code)}`).then(toCoupon);

// The shopper's own uses (GET /me/coupons) are in api/account.ts, with the other logged-in calls.
