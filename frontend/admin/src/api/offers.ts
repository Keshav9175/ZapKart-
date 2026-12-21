/**
 * Offers (coupon codes), from the API (Phase 6).
 * Answers become the design's Offer shape (rupees, times in milliseconds), the same Coupon the website cart uses.
 */
import { api } from '@/api/client';
import { toCoupon, type ApiCoupon } from '@/api/offers';
import type { Offer } from '@admin/data/types';

/* ------------------------------------------------------------ API shapes */

export interface ApiAdminOffer extends ApiCoupon {
  id: number;
  /** Orders that used it and were not cancelled. Money in paise. */
  stats: { orders: number; given: number; sales: number };
  /** An order used it once (cancelled ones count): only the end and limits can change. */
  locked: boolean;
  createdAt: string;
}

export interface ApiOfferUse {
  orderId: string;
  customerId: number;
  customerName: string;
  storeId: string;
  at: string;
  off: number;
  total: number;
}

/** One order that used a code, for the offer's page. Money in rupees. */
export interface OfferUseRow {
  orderId: string;
  customerId: string;
  customerName: string;
  storeId: string;
  at: number;
  off: number;
  total: number;
}

const rupees = (paise: number) => paise / 100;
const paise = (rupees: number) => Math.round(rupees * 100);

export const toOffer = (o: ApiAdminOffer): Offer => ({
  ...toCoupon(o),
  id: String(o.id),
  used: o.used,
  locked: o.locked,
  stats: { orders: o.stats.orders, given: rupees(o.stats.given), sales: rupees(o.stats.sales) },
});

/** Offer → what POST and PUT take. "Not set" goes as null, which the server reads as "no limit". */
const toInput = (o: Offer) => ({
  code: o.code,
  kind: o.off === 'delivery' ? 'delivery' : typeof o.off === 'number' ? 'amount' : 'percent',
  amount: typeof o.off === 'number' ? paise(o.off) : undefined,
  percent: typeof o.off === 'object' ? o.off.percent : undefined,
  upTo: typeof o.off === 'object' ? paise(o.off.upTo) : undefined,
  minOrder: paise(o.minOrder),
  startsAt: new Date(o.startsAt).toISOString(),
  endsAt: new Date(o.endsAt).toISOString(),
  totalUses: o.totalUses ?? null,
  perShopper: o.perShopper ?? null,
  newOnly: !!o.newOnly,
  hidden: !!o.hidden,
  storeIds: o.storeIds ?? [],
  categoryIds: o.categoryIds ?? [],
});

/** The server names fields as the API does; the form names them its own way. */
const fieldNames: Record<string, string> = { startsAt: 'starts', endsAt: 'ends', storeIds: 'stores', categoryIds: 'categories' };
export const formField = (field: string | undefined) => (field ? fieldNames[field] ?? field : undefined);

/* ------------------------------------------------------------- requests */

export const listOffers = () => api<{ offers: ApiAdminOffer[] }>('/admin/offers').then((r) => r.offers.map(toOffer));
export const getOfferUses = (id: string) => api<{ uses: ApiOfferUse[] }>(`/admin/offers/${id}/uses`).then((r) => r.uses.map((u): OfferUseRow => ({
  orderId: u.orderId, customerId: `cu-${u.customerId}`, customerName: u.customerName, storeId: u.storeId, at: Date.parse(u.at), off: rupees(u.off), total: rupees(u.total),
})));

export const createOffer = (o: Offer) => api<ApiAdminOffer>('/admin/offers', { method: 'POST', body: toInput(o) }).then(toOffer);
export const updateOffer = (o: Offer) => api<ApiAdminOffer>(`/admin/offers/${o.id}`, { method: 'PUT', body: toInput(o) }).then(toOffer);
export const pauseOffer = (id: string) => api<ApiAdminOffer>(`/admin/offers/${id}/pause`, { method: 'POST' }).then(toOffer);
export const resumeOffer = (id: string) => api<ApiAdminOffer>(`/admin/offers/${id}/resume`, { method: 'POST' }).then(toOffer);
export const endOffer = (id: string) => api<ApiAdminOffer>(`/admin/offers/${id}/end`, { method: 'POST' }).then(toOffer);
export const deleteOffer = (id: string) => api<void>(`/admin/offers/${id}`, { method: 'DELETE' });
