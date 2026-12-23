/** Small rules the whole dashboard shares: order steps, lateness, stock levels, totals. */
import { Bike, CircleCheck, CircleX, PackageCheck, PackageOpen, Sparkle } from 'lucide-react';
import type { BadgeProps, IconType, StatusProps } from '@/zapkart';
import { minutesSince } from './clock';
import type { CatalogProduct, Order, OrderStatus, PlatformSettings, StaffStatus, StockLevelName, StockRecord, StoreStatus } from './types';

interface StatusInfo {
  label: string;
  /** Line in the order history. */
  event: string;
  tone: StatusProps['tone'];
  icon: IconType;
  /** Button that moves the order out of this status. */
  action?: string;
  /** Toast after pressing it. */
  done?: string;
}

export const statusInfo: Record<OrderStatus, StatusInfo> = {
  placed: { label: 'New', event: 'Order placed', tone: 'warning', icon: Sparkle, action: 'Accept', done: 'Order accepted' },
  accepted: { label: 'Packing', event: 'Accepted', tone: 'primary', icon: PackageOpen, action: 'Mark packed', done: 'Order packed' },
  packed: { label: 'Packed', event: 'Packed', tone: 'primary', icon: PackageCheck, action: 'Give to rider', done: 'Order is out for delivery' },
  out_for_delivery: { label: 'On the way', event: 'Out for delivery', tone: 'primary', icon: Bike, action: 'Mark delivered', done: 'Order delivered' },
  delivered: { label: 'Delivered', event: 'Delivered', tone: 'success', icon: CircleCheck },
  cancelled: { label: 'Cancelled', event: 'Cancelled', tone: 'neutral', icon: CircleX },
};

export const flow: OrderStatus[] = ['placed', 'accepted', 'packed', 'out_for_delivery', 'delivered'];
export const nextStatus = (s: OrderStatus): OrderStatus | undefined => (s === 'cancelled' ? undefined : flow[flow.indexOf(s) + 1]);
export const isActive = (o: Order) => o.status !== 'delivered' && o.status !== 'cancelled';
/** Orders can only be cancelled before they are packed. */
export const canCancel = (o: Order) => o.status === 'placed' || o.status === 'accepted';

/** Past the promised time and still not at the door. */
export const isLate = (o: Order, now: number, settings: PlatformSettings) => isActive(o) && minutesSince(o.placedAt, now) >= settings.deliverWithin;
/** Still in the store after the packing target. */
export const isSlow = (o: Order, now: number, settings: PlatformSettings) =>
  (o.status === 'placed' && minutesSince(o.placedAt, now) >= 2) || (o.status === 'accepted' && minutesSince(o.placedAt, now) >= settings.packWithin);

export function lineInfo(order: Order, products: CatalogProduct[]) {
  return order.lines.flatMap((l) => {
    const product = products.find((p) => p.id === l.productId);
    const pack = product?.packs.find((k) => k.id === l.packId);
    return product && pack ? [{ ...l, product, pack, each: l.price ?? pack.price, amount: (l.price ?? pack.price) * l.quantity }] : [];
  });
}

export function orderTotal(order: Order, products: CatalogProduct[], settings: PlatformSettings) {
  // Orders from the API keep the bill they were placed with
  if (order.bill) return order.bill;
  const items = lineInfo(order, products).reduce((sum, l) => sum + l.amount, 0);
  const delivery = items >= settings.freeDeliveryFrom ? 0 : settings.deliveryFee;
  // A replacement is free
  if (order.replaces) return { items, delivery: 0, handling: 0, coupon: 0, total: 0 };
  const coupon = order.coupon?.off ?? 0;
  return { items, delivery, handling: settings.handlingFee, coupon, total: items + delivery + settings.handlingFee - coupon };
}

/** Placed today and paid for. Older orders and free replacements never count in today's numbers. */
export const isSaleToday = (o: Order, now: number) => !o.replaces && o.placedAt >= new Date(now).setHours(0, 0, 0, 0);

export const itemCount = (o: Order) => o.lines.reduce((n, l) => n + l.quantity, 0);

/** Minutes from order to door, for delivered orders. */
export const deliveryMinutes = (o: Order) => {
  const done = o.times?.delivered ?? o.events.find((e) => e.label === 'Delivered')?.at;
  return done ? Math.round((done - o.placedAt) / 60_000) : undefined;
};

/** When the order reached this step, or undefined. */
export const stepTime = (o: Order, s: OrderStatus) => (o.times ? (s === 'placed' ? o.placedAt : o.times[s]) : o.events.find((e) => e.label === statusInfo[s].event)?.at);

/* ------------------------------------------------------------------- Stock */

export const stockLevel = (r: StockRecord): StockLevelName => (r.hidden ? 'hidden' : r.stock === 0 ? 'out' : r.stock <= r.reorderAt ? 'low' : 'ok');

export const stockInfo: Record<StockLevelName, { label: string; tone: StatusProps['tone'] }> = {
  ok: { label: 'In stock', tone: 'success' },
  low: { label: 'Low', tone: 'warning' },
  out: { label: 'Out of stock', tone: 'danger' },
  hidden: { label: 'Hidden', tone: 'neutral' },
};

/* ---------------------------------------------------------- Other statuses */

export const storeStatusInfo: Record<StoreStatus, { label: string; tone: StatusProps['tone'] }> = {
  open: { label: 'Active', tone: 'success' },
  paused: { label: 'Inactive', tone: 'warning' },
  closed: { label: 'Archived', tone: 'neutral' },
  setup: { label: 'Setting up', tone: 'neutral' },
};

/** Open or paused: it has stock and a team. */
export const isRunning = (s: { status: StoreStatus }) => s.status === 'open' || s.status === 'paused';

export const staffStatusInfo: Record<StaffStatus, { label: string; tone: StatusProps['tone'] }> = {
  active: { label: 'Active', tone: 'success' },
  invited: { label: 'Invited', tone: 'primary' },
  off: { label: 'Deactivated', tone: 'neutral' },
};

export const productStatusInfo: Record<CatalogProduct['status'], { label: string; tone: BadgeProps['tone'] }> = {
  live: { label: 'On sale', tone: 'success' },
  draft: { label: 'Draft', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'outline' },
};

export const paymentInfo: Record<Order['payment']['state'], { label: string; tone: BadgeProps['tone'] }> = {
  paid: { label: 'Paid', tone: 'success' },
  due: { label: 'Collect cash', tone: 'warning' },
  'refund-requested': { label: 'Refund asked', tone: 'danger' },
  'part-refunded': { label: 'Part refunded', tone: 'outline' },
  refunded: { label: 'Refunded', tone: 'outline' },
  free: { label: 'Free', tone: 'outline' },
};

/** "22:30" → "10:30 pm" */
export function clockTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
}
