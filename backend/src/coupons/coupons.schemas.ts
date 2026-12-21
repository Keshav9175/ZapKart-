import { z } from 'zod';

/* What goes in and out of the coupon routes. Money in paise, times as ISO dates. */

export const couponKinds = ['amount', 'percent', 'delivery'] as const;
export type CouponKind = (typeof couponKinds)[number];

export const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,15}$/, 'Use 4 to 15 letters and numbers.').meta({ example: 'FRESH10' });

/* ------------------------------------------------------------------ out */

export const couponSchema = z.object({
  code: z.string().meta({ example: 'FRESH10' }),
  kind: z.enum(couponKinds).meta({ description: 'amount: ₹ off · percent: % of the items it works on, up to upTo · delivery: free delivery.' }),
  amount: z.number().int().nullable().meta({ description: 'kind "amount": paise off.', example: 3000 }),
  percent: z.number().int().nullable().meta({ example: 10 }),
  upTo: z.number().int().nullable().meta({ description: 'kind "percent": the most it takes off, paise.', example: 5000 }),
  minOrder: z.number().int().meta({ description: 'Item total it starts working from, paise.', example: 9900 }),
  startsAt: z.string(),
  endsAt: z.string(),
  totalUses: z.number().int().nullable().meta({ description: 'null = no limit.' }),
  used: z.number().int().meta({ description: 'Orders using it now. A cancelled order gives its use back.' }),
  perShopper: z.number().int().nullable().meta({ description: 'null = no limit.' }),
  newOnly: z.boolean().meta({ description: 'Only for shoppers without an order yet.' }),
  storeIds: z.array(z.string()).meta({ description: 'Store slugs. Empty = every store.' }),
  categoryIds: z.array(z.string()).meta({ description: 'Category slugs. Empty = every product.' }),
  hidden: z.boolean().meta({ description: 'Not in the cart list. Works when the code is typed.' }),
  paused: z.boolean(),
});
export const couponListSchema = z.object({ coupons: z.array(couponSchema) });

export const myCouponsSchema = z.object({
  newShopper: z.boolean().meta({ description: 'No order yet (cancelled ones don\'t count): new-shopper codes work.' }),
  uses: z.record(z.string(), z.number().int()).meta({ description: 'How often this shopper used each code: { FRESH10: 2 }.' }),
});

export const adminOfferSchema = couponSchema.extend({
  id: z.number().int(),
  stats: z.object({
    orders: z.number().int(),
    given: z.number().int().meta({ description: 'Discount given on those orders, paise.' }),
    sales: z.number().int().meta({ description: 'What those orders came to, paise.' }),
  }).meta({ description: 'Orders that used it and were not cancelled.' }),
  locked: z.boolean().meta({ description: 'An order used it once (cancelled ones count). Then only its end, limits, "new shoppers only" and "hidden" can change, and it can be ended but not deleted.' }),
  createdAt: z.string(),
});
export const adminOfferListSchema = z.object({ offers: z.array(adminOfferSchema) });

export const offerUseListSchema = z.object({
  uses: z.array(z.object({
    orderId: z.string().meta({ example: 'ZK-10001' }),
    customerId: z.number().int(),
    customerName: z.string(),
    storeId: z.string().meta({ description: 'Store slug.' }),
    at: z.string(),
    off: z.number().int(),
    total: z.number().int(),
  })),
});

/* ------------------------------------------------------------------- in */

const limit = z.number().int().min(1, 'Leave it empty for no limit.').max(1_000_000).nullable().optional();
const slugs = z.array(z.string().regex(/^[a-z0-9-]{1,100}$/)).max(100).optional();

/** Add an offer. The same checks as the admin form. */
export const offerInputSchema = z.object({
  code: couponCode,
  kind: z.enum(couponKinds),
  amount: z.number().int().positive('Add an amount.').max(10_000_000).optional().meta({ description: 'Paise. Needed for kind "amount".' }),
  percent: z.number().int().min(1, 'Between 1 and 90.').max(90, 'Between 1 and 90.').optional(),
  upTo: z.number().int().positive('Add an amount.').max(10_000_000).optional().meta({ description: 'Paise. Needed for kind "percent".' }),
  minOrder: z.number().int().min(0).max(10_000_000).default(0),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.iso.datetime({ offset: true }),
  totalUses: limit,
  perShopper: limit,
  newOnly: z.boolean().default(false),
  hidden: z.boolean().default(false),
  storeIds: slugs.meta({ description: 'Store slugs. Leave out or empty for every store.' }),
  categoryIds: slugs.meta({ description: 'Category slugs. Leave out or empty for every product.' }),
}).superRefine((b, ctx) => {
  if (b.kind === 'amount') {
    if (!b.amount) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Add an amount.' });
    else if (b.minOrder < b.amount) ctx.addIssue({ code: 'custom', path: ['minOrder'], message: `At least ₹${b.amount / 100}, the same as the discount.` });
  }
  if (b.kind === 'percent') {
    if (!b.percent) ctx.addIssue({ code: 'custom', path: ['percent'], message: 'Between 1 and 90.' });
    if (!b.upTo) ctx.addIssue({ code: 'custom', path: ['upTo'], message: 'Add an amount.' });
  }
  if (new Date(b.endsAt) <= new Date(b.startsAt)) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'It has to end after it starts.' });
});

/** Change an offer. Once an order used it, only the end, the limits and "show in the list" can change. */
export const offerUpdateSchema = offerInputSchema;

export type CouponView = z.infer<typeof couponSchema>;
export type AdminOfferView = z.infer<typeof adminOfferSchema>;
export type OfferInput = z.infer<typeof offerInputSchema>;
