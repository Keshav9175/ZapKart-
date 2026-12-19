/** Orders of the sample shopper. Same numbers, items, times and riders as c02 in the admin dashboard. Nothing is shared live. */
import type { OrderFix, PlacedOrder } from '@/checkout/orders';
import { computeBill, type CartLine, type PaymentWay } from '@/zapkart';
import { addresses, billRules, findProduct } from './shop';

const at = (day: number, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2026, 11, day, h, m).getTime();
};

type Row = [productId: string, packId: string, quantity: number, price?: number];
interface Draft extends Pick<PlacedOrder, 'id' | 'status'> {
  day: number;
  /** When each step happened, in order: placed, accepted, packed, on the way, delivered. */
  steps: string[];
  cancelled?: string;
  rows: Row[];
  payment: PaymentWay;
  coupon?: [code: string, off: number];
  rest?: Partial<PlacedOrder>;
}

const STEPS = ['placed', 'accepted', 'packed', 'out_for_delivery', 'delivered'] as const;

function order({ id, status, day, steps, cancelled, rows, payment, coupon, rest }: Draft): PlacedOrder {
  const lines: CartLine[] = rows.flatMap(([productId, packId, quantity, price]) => {
    const product = findProduct(productId);
    const pack = product?.packs.find((p) => p.id === packId);
    return product && pack ? [{ product, pack: { ...pack, price: price ?? pack.price }, quantity }] : [];
  });
  const bill = computeBill(lines, billRules);
  const off = coupon?.[1] ?? 0;
  return {
    id, status, payment, sample: true, storeId: 'indiranagar', etaMinutes: 10, placedAt: at(day, steps[0]),
    times: { ...Object.fromEntries(steps.map((t, i) => [STEPS[i], at(day, t)])), ...(cancelled && { cancelled: at(day, cancelled) }) },
    lines: lines.map(({ product, pack, quantity }) => ({ productId: product.id, packId: pack.id, name: product.name, pack: pack.label, quantity, price: pack.price, mrp: pack.mrp })),
    bill: { ...bill, couponOff: off, total: bill.total - off }, coupon: coupon?.[0], address: addresses[0], ...rest,
  };
}

const fix = (id: string, kind: OrderFix['kind'], state: OrderFix['state'], amount: number, askedAt: number, lines: OrderFix['lines'], rest: Partial<OrderFix> = {}): OrderFix => ({ id, kind, state, amount, askedAt, lines, ...rest });

export const sampleOrders: PlacedOrder[] = [
  order({ id: 'ZK-48351', status: 'accepted', day: 15, steps: ['11:35', '11:36'], rows: [['eggs', '12-eggs', 1], ['bread', '400-g', 2], ['chips-tomato', '100-g', 1]], payment: 'upi', coupon: ['FRESH10', 24] }),
  order({ id: 'ZK-48334', status: 'out_for_delivery', day: 15, steps: ['11:20', '11:21', '11:24', '11:25'], rows: [['tea', '250-g', 1], ['dishwash', '500-ml', 1], ['bhujia', '200-g', 1]], payment: 'upi', rest: { rider: 'Ravi', note: 'Please do not ring the bell, baby is asleep.' } }),
  order({
    id: 'ZK-48328', status: 'delivered', day: 15, steps: ['10:51', '10:52', '10:57', '10:58', '11:05'], rows: [['dishwash', '500-ml', 1], ['bhujia', '200-g', 1], ['atta', '10-kg', 2], ['chips', '100-g', 2], ['coconut-water', '200-ml', 1]], payment: 'upi',
    rest: { rider: 'Basava', fixes: [fix('f1', 'refund', 'checking', 515, at(15, '11:22'), [{ productId: 'atta', packId: '10-kg', quantity: 1 }], { requestId: 'TK-1037' })] },
  }),
  order({ id: 'ZK-48313', status: 'delivered', day: 15, steps: ['10:00', '10:02', '10:05', '10:07', '10:13'], rows: [['tea', '500-g', 2], ['onion', '1-kg', 1], ['cheese', '10-slices', 1], ['curd', '400-g', 2]], payment: 'upi', coupon: ['DAIRY20', 40], rest: { rider: 'Gopal' } }),
  order({ id: 'ZK-48284', status: 'delivered', day: 15, steps: ['8:57', '8:59', '9:03', '9:04', '9:11'], rows: [['noodles', '4-70-g', 1], ['peanuts', '150-g', 1]], payment: 'cod', rest: { rider: 'Manju' } }),
  order({ id: 'ZK-48280', status: 'delivered', day: 15, steps: ['8:53', '8:54', '8:57', '8:58', '9:04'], rows: [['cookies', '283-g', 2]], payment: 'card', rest: { rider: 'Kiran' } }),
  order({ id: 'ZK-48262', status: 'delivered', day: 15, steps: ['8:34', '8:35', '8:37', '8:38', '8:43'], rows: [['peanuts', '150-g', 2], ['shampoo', '180-ml', 2], ['upma-mix', '200-g', 1], ['toothpaste', '150-g', 1], ['soan-papdi', '250-g', 2]], payment: 'card', coupon: ['FRESH10', 50], rest: { rider: 'Kiran' } }),
  order({
    id: 'ZK-46825', status: 'delivered', day: 13, steps: ['9:40', '9:41', '9:44', '9:45', '9:50'], rows: [['tea', '250-g', 1], ['banana', '6-pieces', 1], ['chips', '100-g', 2]], payment: 'upi',
    rest: { rider: 'Manju', fixes: [fix('f2', 'refund', 'done', 142, at(13, '10:32'), [{ productId: 'tea', packId: '250-g', quantity: 1 }], { requestId: 'TK-1021', doneAt: at(13, '10:32') })] },
  }),
  /* Only on the website. The admin dashboard does not use these numbers. */
  order({
    id: 'ZK-46702', status: 'delivered', day: 11, steps: ['18:20', '18:21', '18:25', '18:26', '18:33'], rows: [['bread', '400-g', 1, 44], ['milk', '1-litre', 2], ['banana', '6-pieces', 1, 39]], payment: 'upi',
    rest: { rider: 'Gopal', fixes: [fix('f3', 'replacement', 'done', 44, at(11, '18:52'), [{ productId: 'bread', packId: '400-g', quantity: 1 }], { requestId: 'TK-1018', doneAt: at(11, '19:08') })] },
  }),
  order({
    id: 'ZK-46510', status: 'cancelled', day: 9, steps: ['19:12'], cancelled: '19:14', rows: [['basmati', '1-kg', 1], ['toor-dal', '1-kg', 1], ['sunflower-oil', '1-litre', 1]], payment: 'card',
    rest: { cancelReason: 'I ordered by mistake', fixes: [fix('f4', 'refund', 'sent', 451, at(9, '19:14'), [], { whole: true })] },
  }),
];
