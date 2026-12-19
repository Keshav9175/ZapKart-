import { useMemo } from 'react';
import { offerStatus, usesByCode, type OfferUse } from '@admin/data/offers';
import { orderTotal } from '@admin/data/rules';
import type { Offer } from '@admin/data/types';
import { useAdmin, useNow } from './AdminData';

const none: OfferUse[] = [];

/** How often each offer was used, counted from the orders. */
export function useOffers() {
  const { offers, orders, products, settings } = useAdmin();
  const now = useNow();
  const uses = useMemo(() => usesByCode(orders, (o) => orderTotal(o, products, settings).total), [orders, products, settings]);
  const usesOf = (o: Offer) => uses[o.code] ?? none;
  return { offers, uses, usesOf, statusOf: (o: Offer) => offerStatus(o, usesOf(o).length, now) };
}
