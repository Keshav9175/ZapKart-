import { useMemo } from 'react';
import { buildPayouts } from '@admin/data/payouts';
import { useAdmin, useNow } from './AdminData';
import { useSession } from './Session';

/** Payouts this person may see. An owner only sees their own. The store picker narrows it further. */
export function usePayouts() {
  const { payouts: records, orders, products, partners, stores, settings } = useAdmin();
  const { shownStores } = useSession();
  const day = new Date(useNow()).setHours(0, 0, 0, 0);
  const all = useMemo(() => buildPayouts({ records, orders, products, partners, stores, settings, now: day }), [records, orders, products, partners, stores, settings, day]);
  return all.filter((p) => shownStores.some((s) => s.partnerId === p.partnerId));
}
