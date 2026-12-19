import type { PlacedOrder } from '@/checkout/orders';
import { orderSteps, timeOf } from '@/data/order-rules';
import { OrderSteps } from '@/zapkart';

/** Where an active order is now, with the time of each step. */
export function OrderProgress({ order }: { order: PlacedOrder }) {
  const timeAt = (status: (typeof orderSteps)[number]['status']) => (status === 'placed' ? order.placedAt : order.times?.[status]);
  return (
    <OrderSteps
      current={orderSteps.findIndex((s) => s.status === order.status)}
      steps={orderSteps.map((s) => { const at = timeAt(s.status); return { label: s.label, time: at ? timeOf(at) : undefined }; })}
    />
  );
}
