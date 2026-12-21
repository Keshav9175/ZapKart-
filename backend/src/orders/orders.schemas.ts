import { z } from 'zod';
import { couponCode } from '../coupons/coupons.schemas.js';

export const orderStatuses = ['placed', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const;
export const paymentMethods = ['upi', 'card', 'netbanking', 'cod'] as const;
export const paymentStates = ['pending', 'paid', 'failed', 'due', 'part_refunded', 'refunded', 'free'] as const;
export type OrderStatus = (typeof orderStatuses)[number];
export type PaymentMethod = (typeof paymentMethods)[number];
export type PaymentState = (typeof paymentStates)[number];

/** "ZK-10001" or 10001 in a URL → 10001. */
export const orderNumber = z.string().regex(/^(ZK-)?\d{1,15}$/i, 'Not an order number').transform((v) => Number(v.replace(/\D/g, '')));
export const showNumber = (id: number) => `ZK-${id}`;

const paise = (description: string, example: number) => z.number().int().meta({ description: `${description} Paise.`, example });

/* ------------------------------------------------------------ shopper: in */

export const placeOrderSchema = z.object({
  addressId: z.number().int().positive().meta({ description: 'One of my saved addresses. Its PIN code picks the store.', example: 12 }),
  lines: z.array(z.object({
    packId: z.number().int().positive().meta({ description: 'Database id of the size (GET /catalog → packs[].id).', example: 7 }),
    quantity: z.number().int().min(1).max(50),
  })).min(1, 'Your cart is empty').max(100),
  paymentMethod: z.enum(paymentMethods),
  note: z.string().trim().max(80).optional().transform((v) => v || undefined).meta({ description: 'For the rider.', example: 'Leave at the door' }),
  couponCode: couponCode.optional().meta({ description: 'A coupon the cart applied. Checked again here: 409 COUPON_PROBLEM says why it doesn’t work.', example: 'FRESH10' }),
  expectedTotal: paise('What the checkout page showed. If prices changed since, the order is refused with PRICE_CHANGED instead of charging a different amount.', 24300),
});

export const verifyPaymentSchema = z.object({
  providerOrderId: z.string().min(1).max(40).meta({ description: 'razorpay_order_id from the payment window.', example: 'order_PZ1h2' }),
  paymentId: z.string().min(1).max(40).meta({ description: 'razorpay_payment_id.', example: 'pay_PZ1h9' }),
  signature: z.string().min(1).max(128).meta({ description: 'razorpay_signature.' }),
});

export const paymentEndedSchema = z.object({
  reason: z.enum(['closed', 'failed']).meta({ description: 'closed: the shopper shut the payment window. failed: the bank said no.' }),
});

export const cancelSchema = z.object({
  reason: z.string().trim().min(3, 'Tell us why').max(200).meta({ example: 'I ordered by mistake' }),
});

/* ----------------------------------------------------------- shopper: out */

const lineSchema = z.object({
  productId: z.string().meta({ description: 'Product slug.', example: 'milk' }),
  packId: z.number().int(),
  name: z.string(),
  pack: z.string().meta({ example: '500 ml' }),
  image: z.string().nullable(),
  quantity: z.number().int(),
  price: paise('For one, when ordered.', 2900),
  mrp: paise('For one.', 3000),
});

const billSchema = z.object({
  itemTotal: z.number().int(), mrpTotal: z.number().int(), deliveryFee: z.number().int(), handlingFee: z.number().int(),
  couponOff: z.number().int().meta({ description: 'Taken off by the coupon.' }), total: z.number().int(),
}).meta({ description: 'All in paise. total = itemTotal + deliveryFee + handlingFee − couponOff.' });

/* ------------------------------------------- refunds and replacements */

export const fixStates = ['waiting', 'sent', 'done', 'declined'] as const;
export type FixState = (typeof fixStates)[number];
/** "TK-1001" or 1001 in a URL or a body → 1001. */
export const ticketNumber = z.string().regex(/^(TK-)?\d{1,15}$/i, 'Not a ticket number').transform((v) => Number(v.replace(/\D/g, '')));
export const showTicket = (id: number) => `TK-${id}`;

const fixItemSchema = z.object({ packId: z.number().int(), quantity: z.number().int() });

/** What the shopper sees of a refund or replacement. Who asked and why it was declined stay inside the team. */
export const shopperFixSchema = z.object({
  id: z.number().int(),
  kind: z.enum(['refund', 'replacement']),
  whole: z.boolean().meta({ description: 'Everything that was left, with delivery and handling.' }),
  amount: paise('What the shopper gets back (after the coupon’s share), or what the replacement is worth.', 5400),
  state: z.enum(fixStates).meta({ description: 'waiting: being checked · sent: money on its way, or the replacement order is made · done · declined.' }),
  items: z.array(fixItemSchema).meta({ description: 'Sizes (packId) and how many. Empty for a whole-order refund of a cancelled order.' }),
  askedAt: z.string(),
  decidedAt: z.string().nullable(),
  ticketId: z.string().nullable().meta({ example: 'TK-1001' }),
  replacementOrderId: z.string().nullable().meta({ example: 'ZK-10007' }),
  replacementDeliveredAt: z.string().nullable().meta({ description: 'When the replacement order was delivered. null = not yet (or not a replacement).' }),
  upi: z.string().nullable(),
});

export const adminFixSchema = shopperFixSchema.extend({
  itemsValue: paise('Those items at full price, before the coupon. Payouts use this.', 6000),
  askedBy: z.string(),
  decidedBy: z.string().nullable(),
  reason: z.string().nullable().meta({ description: 'Why it was declined.' }),
  providerRefundId: z.string().nullable(),
});

const replacesSchema = z.object({ orderId: z.string(), ticketId: z.string().nullable() }).nullable()
  .meta({ description: 'Set on a free replacement order: the order it makes up for.' });

export const orderSchema = z.object({
  id: z.string().meta({ example: 'ZK-10001' }),
  status: z.enum(orderStatuses),
  placedAt: z.string().meta({ description: 'ISO date.' }),
  etaMinutes: z.number().int(),
  store: z.object({ id: z.string().meta({ example: 'indiranagar' }), name: z.string() }),
  lines: z.array(lineSchema),
  bill: billSchema,
  address: z.object({ label: z.string(), line: z.string(), pincode: z.string(), receiver: z.string(), phone: z.string() }),
  note: z.string().nullable(),
  payment: z.object({
    method: z.enum(paymentMethods),
    state: z.enum(paymentStates).meta({ description: 'pending: the payment is being checked, the store doesn\'t see the order yet. due: cash on delivery.' }),
    paidAt: z.string().nullable(),
  }),
  times: z.record(z.string(), z.string()).meta({ description: 'When each step happened: { accepted: ISO date, … }.' }),
  rider: z.string().nullable(),
  cancelReason: z.string().nullable(),
  cancelledBy: z.enum(['shopper', 'store', 'support', 'system']).nullable(),
  coupon: z.object({
    code: z.string(),
    delivery: z.boolean().meta({ description: 'It paid the delivery fee.' }),
    packIds: z.array(z.number().int()).nullable().meta({ description: 'The sizes it worked on (category coupons). null = all items.' }),
  }).nullable(),
  fixes: z.array(shopperFixSchema).meta({ description: 'Refunds and replacements on this order, oldest first.' }),
  replaces: replacesSchema,
});

export const placedSchema = z.object({
  order: orderSchema,
  payment: z.object({
    keyId: z.string().meta({ description: 'Public Razorpay key for the payment window.' }),
    providerOrderId: z.string(),
    amount: z.number().int(),
    currency: z.literal('INR'),
  }).nullable().meta({ description: 'Set for online payment: open the Razorpay window with it. null for cash on delivery.' }),
});

export const orderListSchema = z.object({ orders: z.array(orderSchema) });

/* ------------------------------------------------------------------ admin */

export const adminListQuerySchema = z.object({
  status: z.enum([...orderStatuses, 'active']).optional().meta({ description: 'active = not delivered and not cancelled.' }),
  store: z.string().regex(/^[a-z0-9-]{1,100}$/).optional().meta({ description: 'Store slug.' }),
  days: z.coerce.number().int().min(1).max(365).default(30).meta({ description: 'Orders placed in the last N days. Active orders always come.' }),
});

export const adminOrderSchema = orderSchema.extend({
  customer: z.object({ id: z.number().int(), name: z.string(), phone: z.string().nullable(), email: z.string().nullable(), since: z.string() }),
  events: z.array(z.object({ label: z.string(), at: z.string(), by: z.string() })),
  payments: z.array(z.object({ providerOrderId: z.string(), paymentId: z.string().nullable(), method: z.string().nullable(), amount: z.number().int(), status: z.string(), refundId: z.string().nullable() })),
  fixes: z.array(adminFixSchema),
});

export const adminOrderListSchema = z.object({ orders: z.array(adminOrderSchema) });

export const moveOrderSchema = z.object({
  to: z.enum(['accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled']).meta({ description: 'The next step. Only one step forward at a time; cancel only before packing.' }),
  riderName: z.string().trim().min(2).max(100).optional().meta({ description: 'Needed for out_for_delivery.', example: 'Ravi Kumar' }),
  riderPhone: z.string().regex(/^[6-9]\d{9}$/).optional(),
  reason: z.string().trim().min(3).max(200).optional().meta({ description: 'Needed for cancelled.', example: 'Out of stock' }),
}).superRefine((b, ctx) => {
  if (b.to === 'out_for_delivery' && !b.riderName) ctx.addIssue({ code: 'custom', path: ['riderName'], message: 'Choose the rider' });
  if (b.to === 'cancelled' && !b.reason) ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Give a reason' });
});

export type PlaceOrder = z.infer<typeof placeOrderSchema>;
export type VerifyPayment = z.infer<typeof verifyPaymentSchema>;
export type OrderView = z.infer<typeof orderSchema>;
export type AdminOrderView = z.infer<typeof adminOrderSchema>;
export type AdminFix = z.infer<typeof adminFixSchema>;
export type ShopperFix = z.infer<typeof shopperFixSchema>;
export type AdminListQuery = z.infer<typeof adminListQuerySchema>;
export type MoveOrder = z.infer<typeof moveOrderSchema>;
