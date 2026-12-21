/**
 * Orders, from the API (Phase 5).
 * The server's orders are turned into the shape the design's Orders screens already use (Order, Customer),
 * so the board, the list and the order page keep working the same way.
 * Money comes in paise and is shown in rupees. Times come as ISO dates and become numbers.
 */
import { api } from '@/api/client';
import type { CatalogProduct, Customer, Fix, Order, OrderStatus, PaymentState } from '@admin/data/types';
import { packKey } from './stores';

/* ------------------------------------------------------------ API shapes */

export interface ApiAdminOrder {
  id: string;
  status: OrderStatus;
  placedAt: string;
  etaMinutes: number;
  store: { id: string; name: string };
  lines: { productId: string; packId: number; name: string; pack: string; image: string | null; quantity: number; price: number; mrp: number }[];
  bill: { itemTotal: number; mrpTotal: number; deliveryFee: number; handlingFee: number; couponOff: number; total: number };
  /** What the coupon did, copied when the order was placed. packIds: the sizes it worked on (null = all). */
  coupon: { code: string; delivery: boolean; packIds: number[] | null } | null;
  address: { label: string; line: string; pincode: string; receiver: string; phone: string };
  note: string | null;
  payment: { method: 'upi' | 'card' | 'netbanking' | 'cod'; state: 'pending' | 'paid' | 'failed' | 'due' | 'part_refunded' | 'refunded' | 'free'; paidAt: string | null };
  times: Partial<Record<OrderStatus, string>>;
  rider: string | null;
  cancelReason: string | null;
  cancelledBy: 'shopper' | 'store' | 'support' | 'system' | null;
  customer: { id: number; name: string; phone: string | null; email: string | null; since: string };
  events: { label: string; at: string; by: string }[];
  payments: { providerOrderId: string; paymentId: string | null; method: string | null; amount: number; status: string; refundId: string | null }[];
  /** Refunds and replacements, oldest first. Amounts in paise. */
  fixes: {
    id: number; kind: 'refund' | 'replacement'; whole: boolean; amount: number; itemsValue: number; state: 'waiting' | 'sent' | 'done' | 'declined';
    items: { packId: number; quantity: number }[]; askedBy: string; askedAt: string; decidedBy: string | null; decidedAt: string | null; reason: string | null;
    ticketId: string | null; replacementOrderId: string | null; upi: string | null; providerRefundId: string | null;
  }[];
  /** Set on a free replacement order. */
  replaces: { orderId: string; ticketId: string | null } | null;
}

/* ------------------------------------------------------------ Converters */

const methods: Record<ApiAdminOrder['payment']['method'], Order['payment']['method']> = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', cod: 'Cash on delivery' };
const states: Record<ApiAdminOrder['payment']['state'], PaymentState> = {
  // pending and failed orders never reach the admin list, the server leaves them out
  pending: 'due', failed: 'due', due: 'due', paid: 'paid', part_refunded: 'part-refunded', refunded: 'refunded', free: 'free',
};
const rupeesOf = (paise: number) => paise / 100;
const time = (iso: string) => new Date(iso).getTime();

/** "cu-12": real shoppers never clash with the sample ones ("c02"). */
export const customerIdOf = (dbId: number) => `cu-${dbId}`;
/** "ZK-10001" → 10001, the number the API takes. */
export const orderDbId = (id: string) => Number(id.replace(/\D/g, ''));

/** The size the admin holds for this line: matched by database id first, then by its name when ordered. */
function packIdOf(line: ApiAdminOrder['lines'][number], products: CatalogProduct[]) {
  const product = products.find((p) => p.id === line.productId);
  return product?.packs.find((k) => k.dbId === line.packId)?.id ?? packKey(line.pack);
}

/** A refund as the screens know it. "sent" (money on its way) and "done" both read as given. */
function toFix(f: ApiAdminOrder['fixes'][number], o: ApiAdminOrder, products: CatalogProduct[]): Fix {
  return {
    id: String(f.id),
    kind: f.kind,
    lines: f.items.map((i) => {
      const line = o.lines.find((l) => l.packId === i.packId);
      return { productId: line?.productId ?? '', packId: line ? packIdOf(line, products) : '', quantity: i.quantity, price: line ? rupeesOf(line.price) : undefined, dbPackId: i.packId };
    }),
    whole: f.whole || undefined,
    amount: rupeesOf(f.amount),
    items: rupeesOf(f.itemsValue),
    state: f.state === 'waiting' ? 'waiting' : f.state === 'declined' ? 'declined' : 'done',
    askedBy: f.askedBy,
    askedAt: time(f.askedAt),
    decidedBy: f.decidedBy ?? undefined,
    decidedAt: f.decidedAt ? time(f.decidedAt) : undefined,
    reason: f.reason ?? undefined,
    ticketId: f.ticketId ?? undefined,
    orderId: f.replacementOrderId ?? undefined,
  };
}

export function toOrder(o: ApiAdminOrder, products: CatalogProduct[]): Order {
  const fixes = (o.fixes ?? []).map((f) => toFix(f, o, products));
  return {
    id: o.id,
    dbId: orderDbId(o.id),
    storeId: o.store.id,
    customerId: customerIdOf(o.customer.id),
    status: o.status,
    placedAt: time(o.placedAt),
    lines: o.lines.map((l) => ({ productId: l.productId, packId: packIdOf(l, products), quantity: l.quantity, price: rupeesOf(l.price), name: l.name, packLabel: l.pack, image: l.image ?? undefined, dbPackId: l.packId })),
    // A refund that waits for an admin shows as "Refund requested"
    payment: { method: methods[o.payment.method], state: fixes.some((f) => f.state === 'waiting' && f.kind === 'refund') ? 'refund-requested' : states[o.payment.state] },
    fixes: fixes.length ? fixes : undefined,
    replaces: o.replaces ? { orderId: o.replaces.orderId, ticketId: o.replaces.ticketId ?? undefined } : undefined,
    events: o.events.map((e) => ({ label: e.label, at: time(e.at), by: e.by })),
    times: Object.fromEntries(Object.entries(o.times).map(([k, v]) => [k, time(v)])),
    rider: o.rider ?? undefined,
    note: o.note ?? undefined,
    cancelReason: o.cancelReason ?? undefined,
    address: { line: o.address.line, receiver: o.address.receiver, phone: o.address.phone },
    // The bill as it was when the order was placed. Later price or fee changes never touch it.
    bill: { items: rupeesOf(o.bill.itemTotal), delivery: rupeesOf(o.bill.deliveryFee), handling: rupeesOf(o.bill.handlingFee), coupon: rupeesOf(o.bill.couponOff ?? 0), total: rupeesOf(o.bill.total) },
    coupon: o.coupon ? {
      code: o.coupon.code,
      off: rupeesOf(o.bill.couponOff ?? 0),
      delivery: o.coupon.delivery || undefined,
      on: o.coupon.packIds?.length ? o.lines.filter((l) => o.coupon!.packIds!.includes(l.packId)).map((l) => `${l.productId}/${packIdOf(l, products)}`) : undefined,
    } : undefined,
  };
}

const monthYear = (iso: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '');
const startOfToday = () => new Date().setHours(0, 0, 0, 0);

/**
 * The shoppers of these orders, for names on the board and the Shoppers page.
 * Orders from before today count in pastOrders/pastSpend, because the screens add today's orders on top.
 */
export function shoppersOf(list: ApiAdminOrder[]): Customer[] {
  const byId = new Map<number, Customer>();
  const midnight = startOfToday();
  for (const o of list) {
    const c = o.customer;
    const shopper = byId.get(c.id) ?? {
      id: customerIdOf(c.id), name: c.name, phone: c.phone ?? '', email: c.email ?? '',
      address: o.address.line, area: o.address.line.split(', ').at(-1) ?? '', joined: monthYear(c.since), pastOrders: 0, pastSpend: 0,
    };
    if (time(o.placedAt) < midnight) {
      shopper.pastOrders += 1;
      if (o.status !== 'cancelled') shopper.pastSpend += rupeesOf(o.bill.total);
    }
    byId.set(c.id, shopper);
  }
  return [...byId.values()];
}

/* ----------------------------------------------------------------- Calls */

/** Active orders, and the last 30 days of finished ones, for the stores this person may see. */
export const listOrders = () => api<{ orders: ApiAdminOrder[] }>('/admin/orders').then((r) => r.orders);
export const getOrder = (id: string) => api<ApiAdminOrder>(`/admin/orders/${orderDbId(id)}`);

export type OrderMove =
  | { to: 'accepted' | 'packed' | 'delivered' }
  | { to: 'out_for_delivery'; riderName: string }
  | { to: 'cancelled'; reason: string };

/** One step forward, or cancel. 409 ORDER_MOVED when someone else changed it first. */
export const moveOrder = (id: string, move: OrderMove) => api<ApiAdminOrder>(`/admin/orders/${orderDbId(id)}/status`, { method: 'PATCH', body: move });

