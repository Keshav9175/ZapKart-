import { z } from 'zod';

/** PO-1001 in the screens, 1001 in the database. */
export const showPayout = (id: number) => `PO-${id}`;

const paise = (description: string, example: number) => z.number().int().meta({ description: `${description} Paise.`, example });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).meta({ example: '2026-12-21' });

export const payoutStatuses = ['week', 'due', 'overdue', 'hold', 'paid', 'none'] as const;
export type PayoutStatus = (typeof payoutStatuses)[number];

/* ------------------------------------------------------------------ Input */

export const payInputSchema = z.object({
  paidOn: day.meta({ description: 'Day the bank sent the money. After the week ended, and not in the future.' }),
  reference: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,24}$/, 'Write the number from the bank. It has 6 to 24 letters or numbers.')
    .meta({ description: 'Bank reference (UTR). Each one pays one payout.', example: 'ZKNEFT2633041' }),
});
export type PayInput = z.infer<typeof payInputSchema>;

export const holdInputSchema = z.object({
  reason: z.string().trim().min(3, 'Write why.').max(255).meta({ description: 'The owner sees it.', example: 'Bank details need a check' }),
});

export const adjustInputSchema = z.object({
  amount: z.number().int().refine((n) => n !== 0, 'Add an amount.').refine((n) => Math.abs(n) <= 10_000_000, 'That is more than ₹1,00,000.')
    .meta({ description: 'Paise. Above zero adds money, below zero takes it off.', example: -240000 }),
  reason: z.string().trim().min(1, 'Write a short reason. The owner sees it.').max(120).meta({ example: 'Freezer repair ZapKart paid for' }),
});
export type AdjustInput = z.infer<typeof adjustInputSchema>;

/* ----------------------------------------------------------------- Output */

const storeTotalsSchema = z.object({
  storeId: z.string().meta({ example: 'indiranagar' }),
  orders: z.number().int(),
  sold: paise('Full price of the items delivered (before coupons).', 2480000),
  refunds: paise('Item refunds taken off.', 12000),
  commission: paise('What ZapKart keeps.', 370200),
  amount: paise('sold − refunds − commission.', 2097800),
});

const payoutOrderSchema = z.object({ id: z.string().meta({ example: 'ZK-10007' }), storeId: z.string(), deliveredAt: z.string(), items: paise('Full price of its items.', 15400) });
const payoutRefundSchema = z.object({
  orderId: z.string(), storeId: z.string(), at: z.string(), items: paise('Item value taken off.', 4000),
  late: z.boolean().meta({ description: 'The order was in an earlier week that was already paid, so it comes off this one.' }),
});

/** The numbers. Counted live until paid, then frozen. */
export const payoutTotalsSchema = z.object({
  rate: z.number().meta({ description: 'Commission percent used.', example: 15 }),
  stores: z.array(storeTotalsSchema),
  sold: paise('All stores.', 2480000),
  refunds: paise('All stores.', 12000),
  commission: paise('All stores.', 370200),
  adjusted: paise('All adjustments together.', -240000),
  carried: paise('Moved here from a week that ended below zero. Zero or less.', 0),
  amount: paise('What the week comes to. Below zero: nothing is paid and it moves to the next week.', 1857800),
  orders: z.array(payoutOrderSchema),
  refundList: z.array(payoutRefundSchema),
});
export type PayoutTotals = z.infer<typeof payoutTotalsSchema>;

export const payoutSchema = payoutTotalsSchema.extend({
  id: z.string().meta({ example: 'PO-1001' }),
  partner: z.object({
    id: z.string().meta({ example: 'fresh-basket' }), name: z.string(),
    commission: z.number().nullable().meta({ description: 'Their own rate. null = the rate in Settings.' }),
    bank: z.object({ holder: z.string().nullable(), last4: z.string().nullable(), ifsc: z.string().nullable() }).meta({ description: 'Only the last 4 digits of the account ever leave the server.' }),
  }),
  weekStart: day.meta({ description: 'Monday, India time.' }),
  due: day.meta({ description: 'Wednesday after the week.' }),
  status: z.enum(payoutStatuses).meta({ description: 'week: still running · due / overdue: to pay · hold · paid · none: nothing to pay (zero or below).' }),
  toPay: paise('amount, never below zero.', 1857800),
  adjustments: z.array(z.object({ id: z.number().int(), amount: z.number().int(), reason: z.string(), by: z.string(), at: z.string() })),
  hold: z.object({ reason: z.string(), by: z.string(), at: z.string() }).nullable(),
  paid: z.object({ on: day, reference: z.string(), by: z.string(), at: z.string() }).nullable(),
  events: z.array(z.object({ label: z.string(), by: z.string(), at: z.string() })).meta({ description: 'History, from the activity log. Only in GET /admin/payouts/:id; the list sends [].' }),
});
export type PayoutView = z.infer<typeof payoutSchema>;

export const payoutListSchema = z.object({
  payouts: z.array(payoutSchema).meta({ description: 'Newest week first. The list leaves out orders, refundList and events (empty arrays): GET /admin/payouts/:id has them.' }),
});
