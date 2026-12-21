import { useEffect, useMemo, useState } from 'react';
import { listHelpers, type Helper } from '@admin/api/support';
import { isOpen } from '@admin/data/support';
import type { Ticket } from '@admin/data/types';
import { useAdmin } from './AdminData';
import { useSession } from './Session';

const none: Ticket[] = [];

/** Tickets this person may see, for the store in view. Tickets without a store show only when all stores are in view. */
export function useMyTickets(): Ticket[] {
  const { tickets } = useAdmin();
  const { shownStores, storeId, role, can } = useSession();
  return useMemo(() => {
    if (!can('tickets.view')) return none;
    return tickets.filter((t) => (t.storeId ? shownStores.some((s) => s.id === t.storeId) : role.scope === 'all' && storeId === 'all'));
  }, [tickets, shownStores, storeId, role, can]);
}

export const openCount = (list: Ticket[]) => list.filter(isOpen).length;

/** Loaded once and shared, so every Assign dialog and filter shows the same people without asking again. */
let helperList: Promise<Helper[]> | undefined;

/** People who can answer shoppers, from the server. With a store: only people who work there or at every store. */
export function useHelpers(storeId?: string): Helper[] {
  const [all, setAll] = useState<Helper[]>([]);
  useEffect(() => {
    let live = true;
    helperList ??= listHelpers().catch((e: unknown) => { helperList = undefined; throw e; });
    helperList.then((list) => { if (live) setAll(list); }).catch(() => { /* the list stays empty; assigning still works for the server's own checks */ });
    return () => { live = false; };
  }, []);
  return useMemo(() => (storeId ? all.filter((h) => !h.storeIds || h.storeIds.includes(storeId)) : all), [all, storeId]);
}
