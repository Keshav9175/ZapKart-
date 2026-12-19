import type { AccountOrder, OrderStatus } from '@/data/account';
import type { Bill, CartLine, DeliveryLocation, PaymentWay } from '@/zapkart';

/** Something given back on an order: money, or the item again. */
export interface OrderFix {
  id: string;
  kind: 'refund' | 'replacement';
  lines: { productId: string; packId: string; quantity: number }[];
  /** Everything on the order, with delivery and handling. */
  whole?: boolean;
  amount: number;
  /** checking: we look at it first · sent: on its way to the shopper · done: it arrived. */
  state: 'checking' | 'sent' | 'done' | 'declined';
  askedAt: number;
  doneAt?: number;
  requestId?: string;
  /** UPI ID for a refund of a cash order. */
  upi?: string;
}

/** An order made at checkout. It sits in the same list as the other orders of the account. */
export interface PlacedOrder extends AccountOrder {
  placedAt: number;
  etaMinutes: number;
  storeId: string;
  lines: { productId: string; packId: string; name: string; pack: string; quantity: number; price: number; mrp: number }[];
  bill: Bill;
  coupon?: string;
  address: DeliveryLocation;
  note?: string;
  payment: PaymentWay;
  /** The payment is still being checked. The store doesn't see the order yet. */
  checking?: boolean;
  /** The payment failed after checking. The order is cancelled and was never placed. */
  unpaid?: boolean;
  /** When each step happened. */
  times?: Partial<Record<OrderStatus, number>>;
  rider?: string;
  cancelReason?: string;
  fixes?: OrderFix[];
  /** Sample order: it stays in its step. */
  sample?: boolean;
}

export const orderLines = (lines: CartLine[]): PlacedOrder['lines'] =>
  lines.map(({ product, pack, quantity }) => ({ productId: product.id, packId: pack.id, name: product.name, pack: pack.label, quantity, price: pack.price, mrp: pack.mrp }));

/** One after the highest number so far. */
export const nextOrderId = (orders: AccountOrder[]) => `ZK-${Math.max(48400, ...orders.map((o) => Number(o.id.replace(/\D/g, '')))) + 1}`;

export const isPlaced = (o: AccountOrder | undefined): o is PlacedOrder => !!o && 'bill' in o && 'address' in o;
