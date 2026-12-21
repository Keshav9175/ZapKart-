/**
 * The logged-in shopper's addresses and orders (Phase 5).
 * The API works in paise and database ids; the website works in rupees and "productSlug/packKey".
 * This file is the only place that turns one into the other.
 */
import type { PlacedOrder } from '@/checkout/orders';
import { catalog, packKey } from '@/data/catalog';
import { places } from '@/data/shop';
import type { Bill, CartLine, DeliveryLocation, PaymentWay } from '@/zapkart';
import { restoreSession } from './auth';
import { api, ApiError } from './client';

type Options = Parameters<typeof api>[1];

/** The access token lasts 15 minutes. When it ran out, get a new one once and try again. Shopper-only files use it too (api/support). */
export async function authed<T>(path: string, options?: Options): Promise<T> {
  try {
    return await api<T>(path, options);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    if (!(await restoreSession())) throw error; // really logged out
    return api<T>(path, options);
  }
}

/* -------------------------------------------------------------- addresses */

export interface ApiAddress {
  id: number; kind: 'Home' | 'Work' | 'Other'; name: string | null; house: string; floor: string | null; building: string | null; landmark: string | null;
  street: string; area: string; pincode: string; receiverName: string; receiverPhone: string; isDefault: boolean; label: string; line: string;
}

export const toLocation = (a: ApiAddress): DeliveryLocation => ({
  id: String(a.id), label: a.label, line: a.line, pincode: a.pincode, receiver: a.receiverName, phone: a.receiverPhone,
  details: { kind: a.kind, house: a.house, floor: a.floor ?? '', building: a.building ?? '', landmark: a.landmark ?? '', street: a.street },
});

/** The address form's answer → what the API saves. The area is the place picked on the map (the end of the line). */
function addressBody(a: DeliveryLocation) {
  const d = a.details;
  if (!d) throw new Error('Only a full address can be saved');
  const area = places.find((p) => p.pincode === a.pincode && a.line.endsWith(p.label))?.label ?? a.line.split(', ').at(-1) ?? '';
  return {
    kind: d.kind, name: d.kind === 'Other' ? a.label : undefined, house: d.house, floor: d.floor, building: d.building, landmark: d.landmark,
    street: d.street, area, pincode: a.pincode, receiverName: a.receiver ?? '', receiverPhone: a.phone ?? '',
  };
}

/** A saved address has a number for an id. A new one still has the form's made-up id. */
export const isSaved = (id: string) => /^\d+$/.test(id);

export const getAddresses = () => authed<{ addresses: ApiAddress[] }>('/me/addresses').then((r) => r.addresses);
export const saveAddress = (a: DeliveryLocation) =>
  authed<ApiAddress>(isSaved(a.id) ? `/me/addresses/${a.id}` : '/me/addresses', { method: isSaved(a.id) ? 'PUT' : 'POST', body: addressBody(a) });
export const deleteAddress = (id: string) => authed<void>(`/me/addresses/${id}`, { method: 'DELETE' });
export const makeDefault = (id: string) => authed<void>(`/me/addresses/${id}/default`, { method: 'PUT' });

/* ----------------------------------------------------------------- orders */

type Step = 'accepted' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
export interface ApiOrder {
  id: string;
  status: PlacedOrder['status'];
  placedAt: string;
  etaMinutes: number;
  store: { id: string; name: string };
  lines: { productId: string; packId: number; name: string; pack: string; image: string | null; quantity: number; price: number; mrp: number }[];
  bill: { itemTotal: number; mrpTotal: number; deliveryFee: number; handlingFee: number; couponOff: number; total: number };
  /** What the coupon did, copied when the order was placed. */
  coupon: { code: string; delivery: boolean; packIds: number[] | null } | null;
  address: { label: string; line: string; pincode: string; receiver: string; phone: string };
  note: string | null;
  payment: { method: PaymentWay; state: 'pending' | 'paid' | 'failed' | 'due' | 'part_refunded' | 'refunded' | 'free'; paidAt: string | null };
  times: Partial<Record<Step, string>>;
  rider: string | null;
  cancelReason: string | null;
  cancelledBy: 'shopper' | 'store' | 'support' | 'system' | null;
  /** Refunds and replacements, oldest first. Amounts in paise. waiting = the team is checking it. */
  fixes: { id: number; kind: 'refund' | 'replacement'; whole: boolean; amount: number; state: 'waiting' | 'sent' | 'done' | 'declined'; items: { packId: number; quantity: number }[]; askedAt: string; decidedAt: string | null; ticketId: string | null; replacementOrderId: string | null; replacementDeliveredAt: string | null; upi: string | null }[];
  /** Set on a free replacement order: the order it makes up for. */
  replaces: { orderId: string; ticketId: string | null } | null;
}

/** What the payment window needs. */
export interface PaymentStart { keyId: string; providerOrderId: string; amount: number; currency: 'INR' }

const rupees = (paise: number) => paise / 100;

/** A size by its database id → the website's product and size keys. A size no longer sold: its slug and label. */
export const lineKeys = (packId: number, label: string, slug = `pack-${packId}`) => {
  const [productId, key] = (catalog.packs.get(packId) ?? `${slug}/${packKey(label)}`).split('/');
  return { productId, packId: key };
};

/** Database pack id ↔ the website's "productSlug/packKey". */
let byKey: Map<string, number> | undefined;
export function packIdOf(productId: string, packId: string): number | undefined {
  byKey ??= new Map([...catalog.packs].map(([id, key]) => [key, id]));
  return byKey.get(`${productId}/${packId}`);
}

export function toPlaced(o: ApiOrder): PlacedOrder {
  const count = o.lines.reduce((n, l) => n + l.quantity, 0);
  const bill: Bill = {
    count, mrpTotal: rupees(o.bill.mrpTotal), itemTotal: rupees(o.bill.itemTotal), savings: rupees(o.bill.mrpTotal - o.bill.itemTotal),
    delivery: rupees(o.bill.deliveryFee), handling: rupees(o.bill.handlingFee), couponOff: rupees(o.bill.couponOff ?? 0), total: rupees(o.bill.total), toFreeDelivery: 0,
  };
  const times: PlacedOrder['times'] = { placed: Date.parse(o.placedAt) };
  for (const [step, at] of Object.entries(o.times)) times[step as Step] = Date.parse(at);
  // Orders refunded before refunds were kept on their own (Phase 5) still show the refund
  const back = o.payment.state === 'refunded' && !o.fixes?.length;
  const fixes: PlacedOrder['fixes'] = (o.fixes ?? []).map((f) => {
    // A made replacement is "on the way" until its own order is delivered
    const coming = f.kind === 'replacement' && f.state === 'done' && !f.replacementDeliveredAt;
    const doneAt = f.kind === 'replacement' ? f.replacementDeliveredAt : f.decidedAt;
    return {
      id: String(f.id), kind: f.kind, whole: f.whole || undefined, amount: rupees(f.amount),
      lines: f.items.map((i) => { const l = o.lines.find((x) => x.packId === i.packId); return { ...lineKeys(i.packId, l?.pack ?? '', l?.productId), quantity: i.quantity }; }),
      state: f.state === 'waiting' ? 'checking' : coming ? 'sent' : f.state, askedAt: Date.parse(f.askedAt), doneAt: doneAt ? Date.parse(doneAt) : undefined,
      requestId: f.ticketId ?? undefined, upi: f.upi ?? undefined,
    };
  });
  return {
    id: o.id, status: o.status, placedAt: Date.parse(o.placedAt), etaMinutes: o.etaMinutes, storeId: o.store.id,
    lines: o.lines.map((l) => ({
      productId: l.productId, packId: catalog.packs.get(l.packId)?.split('/')[1] ?? packKey(l.pack), name: l.name, pack: l.pack,
      quantity: l.quantity, price: rupees(l.price), mrp: rupees(l.mrp),
    })),
    bill,
    coupon: o.coupon?.code,
    address: { id: `order-${o.id}`, label: o.address.label, line: o.address.line, pincode: o.address.pincode, receiver: o.address.receiver, phone: o.address.phone },
    note: o.note ?? undefined,
    payment: o.payment.method,
    checking: o.payment.state === 'pending' || undefined,
    unpaid: o.payment.state === 'failed' || undefined,
    times, rider: o.rider ?? undefined, cancelReason: o.cancelReason ?? undefined,
    // Money paid online that went back after a cancel shows as a refund on the order page
    fixes: back ? [{ id: `refund-${o.id}`, kind: 'refund', lines: [], whole: true, amount: bill.total, state: 'sent', askedAt: times.cancelled ?? Date.now() }] : fixes.length ? fixes : undefined,
    replaces: o.replaces?.orderId,
  };
}

export const getOrders = () => authed<{ orders: ApiOrder[] }>('/orders').then((r) => r.orders.map(toPlaced));
export const getOrder = (id: string) => authed<ApiOrder>(`/orders/${id}`).then(toPlaced);

/** `key`: a new random id for this checkout try, so a double click makes one order. */
export async function placeOrder(input: { key: string; addressId: string; lines: CartLine[]; payment: PaymentWay; note?: string; couponCode?: string; total: number }) {
  const lines = input.lines.map((l) => {
    const packId = packIdOf(l.product.id, l.pack.id);
    if (!packId) throw new ApiError(409, 'NOT_AVAILABLE', `${l.product.name} isn’t sold any more. Remove it to continue.`, undefined, { productId: l.product.id });
    return { packId, quantity: l.quantity };
  });
  const r = await authed<{ order: ApiOrder; payment: PaymentStart | null }>('/orders', {
    method: 'POST', headers: { 'Idempotency-Key': input.key },
    body: { addressId: Number(input.addressId), lines, paymentMethod: input.payment, note: input.note, couponCode: input.couponCode, expectedTotal: Math.round(input.total * 100) },
  });
  return { order: toPlaced(r.order), payment: r.payment };
}

export const confirmPayment = (orderId: string, paid: { providerOrderId: string; paymentId: string; signature: string }) =>
  authed<ApiOrder>(`/orders/${orderId}/payment`, { method: 'POST', body: paid }).then(toPlaced);
export const paymentEnded = (orderId: string, reason: 'closed' | 'failed') =>
  authed<ApiOrder>(`/orders/${orderId}/payment/ended`, { method: 'POST', body: { reason } }).then(toPlaced);
export const cancelOrder = (orderId: string, reason: string) =>
  authed<ApiOrder>(`/orders/${orderId}/cancel`, { method: 'POST', body: { reason } }).then(toPlaced);

/* ---------------------------------------------------------------- coupons */

/** Never ordered yet, and how often each code was used. Decides "new shoppers only" and "uses per shopper". */
export interface MyCoupons {
  newShopper: boolean;
  uses: Record<string, number>;
}
export const getMyCoupons = () => authed<MyCoupons>('/me/coupons');
