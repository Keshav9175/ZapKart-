import { products } from '@/data/shop';
import { DAY, MINUTE, seeded, START } from './clock';
import { eventsFor, makePast, packersAt, pastShopper, toOrder } from './past';
import { initialCustomers, riders } from './people';
import { initialStores } from './stores';
import type { Activity, CatalogProduct, Customer, Inventory, Order, OrderLine, OrderStatus, PlatformSettings } from './types';

export const skuOf = (productId: string, packId: string) => `${productId}/${packId}`;

/* --------------------------------------------------------------- Catalogue */

const drafts = new Set(['tomato-soup']);

export const initialProducts: CatalogProduct[] = products.map((p) => ({ ...p, status: drafts.has(p.id) ? 'draft' : 'live' }));

/* --------------------------------------------------------------- Inventory */

export function seedInventory(): Inventory {
  const out: Inventory = {};
  initialStores.forEach((store, s) => {
    const rand = seeded(900 + s * 17);
    const shelf: Inventory[string] = {};
    for (const p of products) {
      for (const pack of p.packs) {
        const full = Math.max(12, Math.round((pack.stock || 20) * (0.7 + rand() * 0.8)));
        const roll = rand();
        const reorderAt = Math.max(4, Math.round(full * 0.25));
        const stock = store.status === 'setup' ? 0 : roll < 0.035 ? 0 : roll < 0.11 ? Math.max(1, Math.round(reorderAt * rand())) : full;
        shelf[skuOf(p.id, pack.id)] = { stock, reorderAt, hidden: rand() < 0.015 };
      }
    }
    out[store.id] = shelf;
  });
  // Same shortages the customer website shows
  const set = (store: string, sku: string, stock: number) => { const r = out[store]?.[sku]; if (r) out[store][sku] = { ...r, stock }; };
  set('indiranagar', 'cheese/10-slices', 0);
  set('indiranagar', 'coriander/100-g', 3);
  set('indiranagar', 'apple/4-pieces', 4);
  set('indiranagar', 'milk/500-ml', 9);
  set('koramangala', 'paneer/200-g', 0);
  set('koramangala', 'bread/400-g', 0);
  set('hsr', 'eggs/6-eggs', 0);
  return out;
}

/* ------------------------------------------------------------------ Orders */

const perStore: Record<string, number> = { indiranagar: 46, koramangala: 37, hsr: 12, jayanagar: 27, whitefield: 31 };
const notes = ['Please do not ring the bell, baby is asleep.', 'Leave the bag with the guard at gate 2.', 'Call when you reach the lobby.', 'Ripe bananas please, not green.'];
const cancelReasons = ['Shopper changed their mind', 'Item out of stock', 'Wrong address', 'Payment failed'];

/** Minutes ago → status, for the newest orders of an open store. The rest are finished. */
const live: [age: number, status: OrderStatus][] = [
  [0, 'placed'], [1, 'placed'], [3, 'placed'], [4, 'accepted'], [5, 'accepted'], [6, 'packed'], [8, 'packed'], [9, 'out_for_delivery'], [11, 'out_for_delivery'], [19, 'out_for_delivery'],
];
const liveCount: Record<string, number> = { indiranagar: 10, koramangala: 8, jayanagar: 5, whitefield: 7, hsr: 0 };

export function seedOrders(): Order[] {
  const rand = seeded(42);
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)];
  const sellable = products.filter((p) => !drafts.has(p.id));
  const orders: Order[] = [];

  for (const [storeId, total] of Object.entries(perStore)) {
    const area = initialStores.find((s) => s.id === storeId)!.name;
    const locals = initialCustomers.filter((c) => c.area === area && !c.blocked);
    const active = storeId === 'indiranagar' || storeId === 'koramangala' ? live.slice(0, liveCount[storeId]) : live.filter((_, i) => i % 2 === 0 || i > 7).slice(0, liveCount[storeId]);
    for (let i = 0; i < total; i++) {
      const isLive = i < active.length;
      const spread = (START - new Date(START).setHours(6, 10, 0, 0)) / MINUTE - 26;
      const part = (i - active.length + rand()) / (total - active.length);
      // More orders around breakfast, fewer at opening time and just before noon
      const age = isLive ? active[i][0] : 24 + (part + 0.09 * Math.sin(2 * Math.PI * part)) * spread;
      const placedAt = START - age * MINUTE - (isLive ? 20_000 : 0);
      const cancelled = !isLive && rand() < 0.06;
      const status: OrderStatus = isLive ? active[i][1] : cancelled ? 'cancelled' : 'delivered';
      const lines: OrderLine[] = [];
      const size = 1 + Math.floor(rand() * 5);
      while (lines.length < size) {
        const p = pick(sellable);
        if (lines.some((l) => l.productId === p.id)) continue;
        const pack = pick(p.packs);
        lines.push({ productId: p.id, packId: pack.id, quantity: rand() < 0.72 ? 1 : 2, price: pack.price });
      }
      const customer = pick(locals);
      const method = rand() < 0.66 ? 'UPI' : rand() < 0.5 ? 'Card' : 'Cash on delivery';
      const packer = pick(packersAt[storeId]);
      const rider = pick(riders);
      const pace = 0.7 + rand() * 0.75;
      const events = isLive
        ? eventsFor(status, placedAt, customer.name, packer, rider, Math.min(1, age / 6))
        : eventsFor(status, placedAt, customer.name, packer, rider, pace);
      const cancelReason = cancelled ? pick(cancelReasons) : undefined;
      if (cancelled) events.push({ label: 'Cancelled', at: placedAt + 2 * MINUTE, by: cancelReason === 'Item out of stock' ? packer : customer.name });
      orders.push({
        id: '', storeId, customerId: customer.id, status, placedAt, lines, events, cancelReason,
        payment: { method, state: method === 'Cash on delivery' ? (status === 'delivered' ? 'paid' : 'due') : cancelled ? (rand() < 0.5 ? 'refunded' : 'refund-requested') : 'paid' },
        rider: status === 'out_for_delivery' || status === 'delivered' ? rider : undefined,
        note: isLive && i % 4 === 1 ? pick(notes) : undefined,
      });
    }
  }
  orders.sort((a, b) => a.placedAt - b.placedAt);
  orders.forEach((o, i) => { o.id = `ZK-${48210 + i}`; });
  // One delivered order where the customer asked for money back
  const asked = orders.filter((o) => o.storeId === 'indiranagar' && o.status === 'delivered' && o.payment.method !== 'Cash on delivery').slice(-3)[0];
  if (asked) {
    asked.payment.state = 'refund-requested';
    asked.events.push({ label: 'Refund requested: one item was missing', at: asked.placedAt + 22 * MINUTE, by: initialCustomers.find((c) => c.id === asked.customerId)!.name });
  }
  return orders.reverse();
}

/* ----------------------------------------------------------------- History */

export interface DayTotal {
  at: number;
  orders: number;
  sales: number;
  /** Average minutes from order to door. */
  minutes: number;
  cancelled: number;
}

/** Jayanagar was shut for repairs from Monday 23 to Sunday 29 November. */
const CLOSED = new Date(2026, 10, 23).getTime();

/** The last 60 full days for each store, oldest first. */
export const history: Record<string, DayTotal[]> = Object.fromEntries(
  initialStores.filter((s) => s.status !== 'setup').map((store, s) => {
    const rand = seeded(300 + s * 31);
    const base = { indiranagar: 168, koramangala: 149, hsr: 92, jayanagar: 104, whitefield: 121 }[store.id] ?? 90;
    const midnight = new Date(START).setHours(0, 0, 0, 0);
    return [store.id, Array.from({ length: 60 }, (_, i): DayTotal => {
      const at = midnight - (60 - i) * DAY;
      const weekend = [0, 6].includes(new Date(at).getDay()) ? 1.22 : 1;
      const orders = Math.round(base * weekend * (0.82 + (i / 60) * 0.2 + rand() * 0.14)) * (store.id === 'jayanagar' && at >= CLOSED && at < CLOSED + 7 * DAY ? 0 : 1);
      return { at, orders, sales: Math.round(orders * (296 + rand() * 46)), minutes: Math.round((store.etaMinutes + rand() * 2.4 - 0.8) * 10) / 10, cancelled: Math.round(orders * (0.02 + rand() * 0.03)) };
    })];
  }),
);

/** Monday 16 November until yesterday. Orders from before that are only kept as day totals. */
export const PAST_DAYS = 29;
/** Numbers the hand-made older orders use. */
export const olderIds = ['ZK-48063', 'ZK-47600', 'ZK-46825'];
export const past = makePast(Object.entries(history).map(([id, list]) => ({ id, orders: list.slice(-PAST_DAYS).map((d) => d.orders) })), initialProducts, new Set(olderIds));
// Day totals follow the orders, so reports and payouts agree
Object.entries(history).forEach(([id, list]) => list.slice(-PAST_DAYS).forEach((d, i) => { d.sales = past.sales[id][i]; }));

const pastById = new Map(past.orders.map((o) => [o.id, o]));
/** Someone from the sample list, or a shopper from an older order. */
export const shopperOf = (customers: Customer[], id: string, storeId: string): Customer => customers.find((c) => c.id === id) ?? pastShopper(id, initialStores.find((s) => s.id === storeId)?.name);
/** An older order by its number. */
export function pastOrder(id: string | undefined): Order | undefined {
  const o = id ? pastById.get(id) : undefined;
  return o && toOrder(o, pastShopper(o.customerId).name);
}

/* ---------------------------------------------------------------- Activity */

const entry = (minsAgo: number, who: string, text: string, area: Activity['area'], storeId?: string): Activity => ({ id: `a${minsAgo}`, who, text, area, storeId, at: START - minsAgo * MINUTE });
const days = (d: number, mins = 0) => (d * DAY) / MINUTE + mins;

export const initialActivity: Activity[] = [
  entry(7, 'Imran Sheikh', 'Packed 4 orders in a row', 'orders', 'indiranagar'),
  entry(16, 'Kavya Reddy', 'Received 40 × Toned milk, 1 litre', 'inventory', 'indiranagar'),
  entry(28, 'Arjun Rao', 'Made HSR Layout inactive: power cut', 'stores', 'hsr'),
  entry(34, 'Neha Kulkarni', 'Added an adjustment of −₹2,400 to the payout PO-1010', 'payouts'),
  entry(41, 'Meera Iyer', 'Refunded ₹236 to Gayatri Murthy', 'orders', 'hsr'),
  entry(52, 'Rohan Deshpande', 'Added the offer NEWYEAR100', 'offers'),
  entry(56, 'Rohan Deshpande', 'Changed the price of Basmati rice, 5 kg from ₹680 to ₹665', 'products'),
  entry(74, 'Priya Nair', 'Hid Elaichi rusk from shoppers', 'inventory', 'indiranagar'),
  entry(95, 'Farah Ansari', 'Cancelled an order: item out of stock', 'orders', 'koramangala'),
  entry(128, 'Ananya Das', 'Corrected the count of Farm eggs from 12 to 0', 'inventory', 'hsr'),
  entry(190, 'Divya Menon', 'Changed closing time to 11:30 pm', 'stores', 'whitefield'),
  entry(260, 'Vikram Shetty', 'Opened the store for the day', 'stores', 'jayanagar'),
  entry(days(1, 60), 'Aarav Mehta', 'Raised the free delivery limit from ₹149 to ₹199', 'settings'),
  entry(days(1, 170), 'Rohan Deshpande', 'Added Pudina mint chips', 'products'),
  entry(days(1, 305), 'Arjun Rao', 'Invited Joseph Mathew as Order packer', 'staff', 'hsr'),
  entry(days(2, 80), 'Aarav Mehta', 'Created the store Hebbal', 'stores', 'hebbal'),
  entry(days(2, 95), 'Aarav Mehta', 'Invited Ritika Shah as Store manager', 'staff', 'hebbal'),
  entry(days(2, 240), 'Kavya Reddy', 'Received 24 × Dahi, 400 g', 'inventory', 'indiranagar'),
  entry(days(3, 40), 'Aarav Mehta', 'Created the role Accounts', 'staff'),
  entry(days(3, 210), 'Rohan Deshpande', 'Moved Nuts & makhana under Chips & namkeen', 'products'),
  entry(days(4, 130), 'Vikram Shetty', 'Turned off access for Pooja Verma', 'staff', 'jayanagar'),
  entry(days(5, 20), 'Aarav Mehta', 'Turned on cash on delivery', 'settings'),
];

export const initialSettings: PlatformSettings = {
  freeDeliveryFrom: 199, deliveryFee: 25, handlingFee: 5, minimumOrder: 49, packWithin: 5, deliverWithin: 15,
  cashOnDelivery: true, autoPause: false, alertLate: true, alertStock: true, alertRefund: true, dailyEmail: true,
  replyMoving: 5, replyDelivered: 60, replyOther: 24, refundLimit: 500, commission: 15,
};

