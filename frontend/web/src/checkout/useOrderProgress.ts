import { useEffect } from 'react';
import { isActive, type AccountOrder, type OrderStatus } from '@/data/account';
import { isPlaced } from './orders';

/** Time between two steps. Long enough to try cancelling. */
const STEP = 20_000;
/** A pending payment succeeds by itself after this. */
const CHECKING = 60_000;
const STEPS: OrderStatus[] = ['placed', 'accepted', 'packed', 'out_for_delivery', 'delivered'];

/** The status an order should have now. Only orders from checkout move. Cancelled and delivered ones stay. */
export function statusNow(o: AccountOrder, now: number): OrderStatus {
  if (!isPlaced(o) || o.sample || o.checking || !isActive(o)) return o.status;
  return STEPS[Math.min(STEPS.length - 1, Math.max(STEPS.indexOf(o.status), Math.floor((now - o.placedAt) / STEP)))];
}

/** Moves new orders on, as a store and a rider would. */
export function useOrderProgress(orders: AccountOrder[] | undefined, onStatus: (id: string, status: OrderStatus) => void, onPaid: (id: string) => void) {
  useEffect(() => {
    if (!orders?.some((o) => isPlaced(o) && !o.sample && isActive(o))) return;
    const tick = () => orders.forEach((o) => {
      if (isPlaced(o) && o.checking && Date.now() - o.placedAt > CHECKING) onPaid(o.id);
      const next = statusNow(o, Date.now());
      if (next !== o.status) onStatus(o.id, next);
    });
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [orders, onStatus, onPaid]);
}
