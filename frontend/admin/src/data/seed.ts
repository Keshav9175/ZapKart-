import { products } from '@/data/shop';
import type { CatalogProduct, PlatformSettings } from './types';

/* What the screens start with for the moment before the API answers. Everything here is replaced after login. */

const drafts = new Set(['tomato-soup']);

export const initialProducts: CatalogProduct[] = products.map((p) => ({ ...p, status: drafts.has(p.id) ? 'draft' : 'live' }));

export const initialSettings: PlatformSettings = {
  freeDeliveryFrom: 199, deliveryFee: 25, handlingFee: 5, minimumOrder: 49, packWithin: 5, deliverWithin: 15,
  cashOnDelivery: true, autoPause: false, alertLate: true, alertStock: true, alertRefund: true, dailyEmail: true,
  replyMoving: 5, replyDelivered: 60, replyOther: 24, refundLimit: 500, commission: 15,
};

