import { useMemo } from 'react';
import type { NavCount } from '@admin/access/navigation';
import { isRunning, stockLevel } from '@admin/data/rules';
import { useAdmin } from './AdminData';
import { useSession } from './Session';
import { openCount, useMyTickets } from './tickets';

/** Numbers next to the menu entries: things that need someone now. */
export function useNavCounts(): Record<NavCount, number> {
  const { orders, inventory, products } = useAdmin();
  const { shownStores } = useSession();
  const tickets = useMyTickets();
  return useMemo(() => {
    const ids = shownStores.map((s) => s.id);
    const live = new Set(products.filter((p) => p.status === 'live').map((p) => p.id));
    return {
      tickets: openCount(tickets),
      orders: orders.filter((o) => o.status === 'placed' && ids.includes(o.storeId)).length,
      stock: shownStores.filter(isRunning).reduce((n, s) => n + Object.entries(inventory[s.id] ?? {}).filter(([sku, r]) => live.has(sku.split('/')[0]) && stockLevel(r) === 'out').length, 0),
    };
  }, [orders, inventory, products, shownStores, tickets]);
}
