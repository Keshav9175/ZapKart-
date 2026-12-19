/**
 * Finished orders of the last four weeks. Made once, the same every time. Payouts, offers and reports count from these,
 * so the numbers always add up. The Orders page only lists today, but each of these opens by its number.
 */
import { coupons } from '@/data/offers';
import { couponOff, couponItems, couponProblem } from '@/zapkart/store/offers';
import { DAY, HOUR, MINUTE, seeded, START } from './clock';
import { riders } from './people';
import type { CatalogProduct, Customer, Fix, Order, OrderCoupon, OrderLine, OrderStatus } from './types';

export interface PastOrder {
  id: string;
  storeId: string;
  customerId: string;
  placedAt: number;
  deliveredAt: number;
  lines: OrderLine[];
  /** Full price of the items. */
  items: number;
  /** What the shopper paid. */
  total: number;
  method: Order['payment']['method'];
  packer: string;
  coupon?: OrderCoupon;
  fix?: Fix;
}

export const packersAt: Record<string, string[]> = {
  indiranagar: ['Imran Sheikh', 'Lakshmi Pillai'], koramangala: ['Farah Ansari', 'Nikhil Gowda'], hsr: ['Ananya Das'], jayanagar: ['Tanvi Bhat'], whitefield: ['Yusuf Pasha'],
};

export function eventsFor(status: OrderStatus, placedAt: number, customer: string, packer: string, rider: string, pace = 1): Order['events'] {
  const at = (mins: number) => placedAt + mins * pace * MINUTE;
  const steps: Order['events'] = [
    { label: 'Order placed', at: placedAt, by: customer },
    { label: 'Accepted', at: at(1), by: packer },
    { label: 'Packed', at: at(4), by: packer },
    { label: 'Out for delivery', at: at(5), by: rider },
    { label: 'Delivered', at: at(10), by: rider },
  ];
  const n = { placed: 1, accepted: 2, packed: 3, out_for_delivery: 4, delivered: 5, cancelled: 1 }[status];
  return steps.slice(0, n);
}

const FIRST = ['Aarohi', 'Vivaan', 'Diya', 'Arnav', 'Meher', 'Kabeer', 'Tara', 'Rehan', 'Anika', 'Yash', 'Sana', 'Dhruv', 'Pallavi', 'Omkar', 'Ritu', 'Manav', 'Lavanya', 'Farhan', 'Isha', 'Suresh', 'Noor', 'Girish', 'Bhavna', 'Joel', 'Kriti', 'Pranav', 'Asma', 'Varun', 'Deepa', 'Nakul'];
const LAST = ['Shenoy', 'Bhatt', 'Khan', 'Pillai', 'Desai', 'Nambiar', 'Chawla', 'DSouza', 'Iyengar', 'Mistry', 'Gupta', 'Hussain', 'Kamath', 'Thomas', 'Bose', 'Reddy', 'Kaur', 'Joshi', 'Menon', 'Sethi', 'Naik', 'Roy', 'Kulkarni', 'Saxena', 'Rodrigues', 'Murthy', 'Anand'];

/** A shopper who is not in the sample list. The name comes from the number, so it never changes. */
export function pastShopper(id: string, area = ''): Customer {
  const n = Number(id.slice(1)) * 7919;
  return { id, name: `${FIRST[n % FIRST.length]} ${LAST[Math.floor(n / FIRST.length) % LAST.length]}`, phone: `97${String(10_000_000 + (n % 89_999_999)).slice(0, 8)}`, email: '', address: `${(n % 190) + 1}, ${(n % 12) + 1}th Cross, ${area}`, area, joined: '', pastOrders: n % 23, pastSpend: 0 };
}

interface Store { id: string; orders: number[] }

/** Refunds are given between 9 am and 10 pm. */
function daytime(at: number) {
  const day = new Date(at).setHours(0, 0, 0, 0);
  const hour = new Date(at).getHours();
  return hour < 9 ? day + 9 * HOUR + (at % HOUR) : hour >= 22 ? day + 33 * HOUR + (at % HOUR) : at;
}

/** `stores` holds the number of orders for each day, oldest first, ending yesterday. */
export function makePast(stores: Store[], products: CatalogProduct[], skip: Set<string>): { orders: PastOrder[]; sales: Record<string, number[]>; used: Record<string, number> } {
  const rand = seeded(7);
  const dice = seeded(77);
  const sellable = products.filter((p) => p.status === 'live');
  const aisle = new Map(products.map((p) => [p.id, p.categoryId]));
  const midnight = new Date(START).setHours(0, 0, 0, 0);
  const days = stores[0].orders.length;
  const used: Record<string, number> = {};
  const byShopper = new Map<string, number>();
  const orders: PastOrder[] = [];
  const name = (id: string) => id;
  // The rare ones first, so every offer gets some orders
  const tried = [...coupons].sort((a, b) => (b.totalUses !== undefined || b.newOnly ? 1 : 0) - (a.totalUses !== undefined || a.newOnly ? 1 : 0) || b.minOrder - a.minOrder);
  let fresh = 900_000;

  const draft: PastOrder[] = [];
  stores.forEach((store, s) => {
    store.orders.forEach((count, d) => {
      const opens = midnight - (days - d) * DAY + 6 * HOUR + 5 * MINUTE;
      for (let i = 0; i < count; i++) {
        const part = (i + rand()) / count;
        const placedAt = opens + Math.max(0, part + 0.06 * Math.sin(4 * Math.PI * part)) * 16.6 * HOUR;
        const lines: OrderLine[] = [];
        const size = 1 + Math.floor(rand() * 4.2);
        while (lines.length < size) {
          const p = sellable[Math.floor(rand() * sellable.length)];
          if (lines.some((l) => l.productId === p.id)) continue;
          const pack = p.packs[Math.floor(rand() * p.packs.length)];
          lines.push({ productId: p.id, packId: pack.id, quantity: rand() < 0.8 ? 1 : 2, price: pack.price });
        }
        const packers = packersAt[store.id] ?? ['Store team'];
        draft.push({
          id: '', storeId: store.id, customerId: rand() < 0.04 ? `n${fresh++}` : `p${(s + 1) * 1000 + Math.floor(rand() * 620)}`, placedAt, deliveredAt: placedAt + (7 + rand() * 8) * MINUTE, lines,
          items: lines.reduce((n, l) => n + l.price! * l.quantity, 0), total: 0, method: rand() < 0.66 ? 'UPI' : rand() < 0.5 ? 'Card' : 'Cash on delivery', packer: packers[Math.floor(rand() * packers.length)],
        });
      }
    });
  });
  draft.sort((a, b) => a.placedAt - b.placedAt);

  const sales = Object.fromEntries(stores.map((s) => [s.id, Array<number>(days).fill(0)]));
  const firstDay = midnight - days * DAY;
  draft.forEach((o, i) => {
    o.id = `ZK-${48210 - draft.length + i}`;
    const delivery = o.items >= 199 ? 0 : 25;
    if (dice() < 0.24) {
      const items = o.lines.map((l) => ({ categoryId: aisle.get(l.productId) ?? '', amount: l.price! * l.quantity, key: `${l.productId}/${l.packId}` }));
      for (const c of tried) {
        if (dice() < 0.45) continue;
        const mine = `${c.code}:${o.customerId}`;
        // Paused two days ago
        if (c.paused && o.placedAt > START - 2 * DAY) continue;
        const why = couponProblem({ ...c, paused: false, used: used[c.code] ?? 0 }, { items, storeId: o.storeId, deliveryFee: delivery, now: o.placedAt, newShopper: o.customerId[0] === 'n', usedByShopper: byShopper.get(mine) ?? 0, storeName: name, categoryName: name });
        if (why) continue;
        used[c.code] = (used[c.code] ?? 0) + 1;
        byShopper.set(mine, (byShopper.get(mine) ?? 0) + 1);
        o.coupon = { code: c.code, off: couponOff(c, items, delivery), delivery: c.off === 'delivery' || undefined, on: c.categoryIds?.length ? couponItems(c, items).map((x) => x.key) : undefined };
        break;
      }
    }
    o.total = o.items + delivery + 5 - (o.coupon?.off ?? 0);
    sales[o.storeId][Math.floor((o.placedAt - firstDay) / DAY)] += o.total;
    // Now and then one item comes back. Most on the same day, some a few days later
    if (dice() < 0.016) {
      const l = o.lines[Math.floor(dice() * o.lines.length)];
      const at = daytime(o.deliveredAt + (dice() < 0.7 ? (10 + dice() * 90) * MINUTE : (1 + dice() * 5) * DAY));
      const items = l.price! * l.quantity;
      const c = o.coupon;
      const on = (x: OrderLine) => !c?.on || c.on.includes(`${x.productId}/${x.packId}`);
      const share = c && !c.delivery && on(l) ? Math.round((c.off * items) / o.lines.filter(on).reduce((n, x) => n + x.price! * x.quantity, 0)) : 0;
      if (at < START - HOUR) o.fix = { id: `fix-${o.id}`, kind: 'refund', lines: [l], items, amount: items - share, state: 'done', askedBy: dice() < 0.5 ? 'Meera Iyer' : 'Kabir Sethi', askedAt: at };
    }
    if (!skip.has(o.id)) orders.push(o);
  });
  // Two refunds that came after their week was paid, while the store was closed. That week goes below zero
  [10, 11].forEach((day, i) => {
    const o = orders.find((x) => x.storeId === 'jayanagar' && !x.fix && !x.coupon && x.placedAt > firstDay + (4 + i) * DAY && x.lines.length > 1 && x.lines[0].price! * x.lines[0].quantity > 120);
    if (!o) return;
    const items = o.lines[0].price! * o.lines[0].quantity;
    o.fix = { id: `fix-${o.id}`, kind: 'refund', lines: [o.lines[0]], items, amount: items, state: 'done', askedBy: 'Meera Iyer', askedAt: firstDay + day * DAY + (11 + i * 4) * HOUR + 20 * MINUTE };
  });
  return { orders, sales, used };
}

/** The same order in the shape the order page uses. */
export function toOrder(p: PastOrder, shopper: string): Order {
  const rider = riders[Number(p.id.slice(-2)) % riders.length];
  return {
    id: p.id, storeId: p.storeId, customerId: p.customerId, status: 'delivered', placedAt: p.placedAt, lines: p.lines, coupon: p.coupon, rider, fixes: p.fix && [p.fix],
    payment: { method: p.method, state: !p.fix ? 'paid' : p.lines.length === 1 ? 'refunded' : 'part-refunded' },
    events: [...eventsFor('delivered', p.placedAt, shopper, p.packer, rider, (p.deliveredAt - p.placedAt) / (10 * MINUTE)), ...(p.fix ? [{ label: `Refunded ₹${p.fix.amount.toLocaleString('en-IN')}`, at: p.fix.askedAt, by: p.fix.askedBy }] : [])],
  };
}
