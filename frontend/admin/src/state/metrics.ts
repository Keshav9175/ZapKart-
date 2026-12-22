import { useMemo } from 'react';
import { MINUTE } from '@admin/data/clock';
import { deliveryMinutes, isActive, isLate, isSaleToday, orderTotal, stockLevel } from '@admin/data/rules';
import { useAdmin, useNow } from './AdminData';
import { useLastWeek } from './reports';
import { useSession } from './Session';

/** The numbers that sit next to each store in lists and cards. */
export function useStoreNumbers() {
  const { stores, orders, products, settings, inventory } = useAdmin();
  const now = useNow();
  return useMemo(() => Object.fromEntries(stores.map((s) => {
    const mine = orders.filter((o) => o.storeId === s.id);
    const good = mine.filter((o) => o.status !== 'cancelled' && isSaleToday(o, now));
    return [s.id, {
      orders: good.length,
      sales: good.reduce((sum, o) => sum + orderTotal(o, products, settings).total, 0),
      waiting: mine.filter(isActive).length,
      late: mine.filter((o) => isLate(o, now, settings)).length,
      refill: Object.values(inventory[s.id] ?? {}).filter((r) => ['low', 'out'].includes(stockLevel(r))).length,
    }];
  })), [stores, orders, products, settings, inventory, now]);
}

/** Today's figures for a set of stores, counted from the orders on screen. */
export function useStoreTotals(storeIds: string[]) {
  const { orders, products, settings } = useAdmin();
  const now = useNow();
  const { can } = useSession();
  const week = useLastWeek(can('orders.view'));
  const key = storeIds.join();
  return useMemo(() => {
    const ids = key.split(',');
    const mine = orders.filter((o) => ids.includes(o.storeId) && isSaleToday(o, now));
    const good = mine.filter((o) => o.status !== 'cancelled');
    const times = good.map(deliveryMinutes).filter((m) => m !== undefined);
    const midnight = new Date(now).setHours(0, 0, 0, 0);
    const hour = new Date(now).getHours();
    const perHour = Array.from({ length: Math.max(0, hour - 5) }, (_, i) => ({
      hour: 6 + i,
      orders: mine.filter((o) => o.placedAt >= midnight + (6 + i) * 60 * MINUTE && o.placedAt < midnight + (7 + i) * 60 * MINUTE).length,
    }));
    // Same weekday last week, up to this time of day (from the API)
    const lastWeek = ids.map((id) => week[id]).filter((d) => d !== undefined);
    const timed = lastWeek.filter((d) => d.minutes !== null);
    return {
      orders: good.length,
      sales: good.reduce((sum, o) => sum + orderTotal(o, products, settings).total, 0),
      cancelled: mine.length - good.length,
      minutes: times.length ? Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10 : undefined,
      perHour,
      before: {
        orders: lastWeek.reduce((s, d) => s + d.orders, 0),
        sales: Math.round(lastWeek.reduce((s, d) => s + d.sales, 0)),
        minutes: timed.length ? timed.reduce((s, d) => s + (d.minutes ?? 0), 0) / timed.length : undefined,
      },
    };
  }, [orders, products, settings, now, key, week]);
}

/** Change against another number, as a whole percent. */
export const change = (value: number, before: number) => (before ? Math.round(((value - before) / before) * 100) : 0);
