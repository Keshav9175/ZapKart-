import { useEffect } from 'react';
import { listOffers } from '@admin/api/offers';
import { useFailure } from '@admin/api/access';
import { offerStatus } from '@admin/data/offers';
import type { Offer } from '@admin/data/types';
import { useAdmin, useNow } from './AdminData';

/** Offers with how often each was used (the server counts: an order takes one use, a cancel gives it back). */
export function useOffers() {
  const { offers } = useAdmin();
  const now = useNow();
  const usedOf = (o: Offer) => o.used ?? 0;
  return { offers, usedOf, statusOf: (o: Offer) => offerStatus(o, usedOf(o), now) };
}

/** Fresh numbers when an Offers page opens: every order and cancel changes them. */
export function useFreshOffers() {
  const { replaceOffers } = useAdmin();
  const failed = useFailure();
  useEffect(() => {
    let live = true;
    listOffers().then((list) => { if (live) replaceOffers(list); }, (error: unknown) => { failed(error); });
    return () => { live = false; };
  }, [replaceOffers, failed]);
}
