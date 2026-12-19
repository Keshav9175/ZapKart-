import { useMemo } from 'react';
import { isOpen } from '@admin/data/support';
import type { Ticket } from '@admin/data/types';
import { useAdmin } from './AdminData';
import { useSession } from './Session';

const none: Ticket[] = [];

/** Tickets this person may see, for the store in view. Tickets without a store show only when all stores are in view. */
export function useMyTickets(): Ticket[] {
  const { tickets } = useAdmin();
  const { shownStores, storeId, role, can, screen } = useSession();
  return useMemo(() => {
    if (screen === 'empty' || !can('tickets.view')) return none;
    return tickets.filter((t) => (t.storeId ? shownStores.some((s) => s.id === t.storeId) : role.scope === 'all' && storeId === 'all'));
  }, [tickets, shownStores, storeId, role, can, screen]);
}

export const openCount = (list: Ticket[]) => list.filter(isOpen).length;

/** People who can answer shoppers. */
export function useHelpers() {
  const { staff, roles } = useAdmin();
  return useMemo(() => staff.filter((s) => s.status === 'active' && roles.find((r) => r.id === s.roleId)?.permissions.includes('tickets.reply')), [staff, roles]);
}
