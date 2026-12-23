import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { PlacedOrder } from '@/checkout/orders';
import { itemsIn, orderLabel, orderNote, when } from '@/data/order-rules';
import { categories, findCategory, findProduct } from '@/data/shop';
import { OrderRow } from '@/zapkart';

/** OrderRow filled from an order. */
export function ShopOrderRow({ order, to, action }: { order: PlacedOrder; to?: string; action?: ReactNode }) {
  return (
    <OrderRow
      id={order.id} linkAs={Link} to={to ?? (order.checking ? `/order-placed/${order.id}` : `/account/orders/${order.id}`)}
      status={orderLabel(order)} note={orderNote(order)} meta={[when(order.placedAt), itemsIn(order.lines), order.storeName].filter(Boolean).join(' · ')} total={order.bill.total} action={action}
      photos={order.lines.map((l) => {
        const product = findProduct(l.productId);
        const category = findCategory(product?.categoryId ?? '') ?? categories[0];
        return { name: l.name, src: product?.image, tint: category.tint, icon: category.icon };
      })}
    />
  );
}
