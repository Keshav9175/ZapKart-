import { z } from 'zod';

const paise = (description: string, example: number) => z.number().int().min(0).max(10_000_000).meta({ description: `${description} Paise.`, example });

/** Everything in the settings row, as the admin sees it. */
export const settingsSchema = z.object({
  freeDeliveryFrom: paise('Item total that makes delivery free.', 19900),
  deliveryFee: paise('Delivery fee.', 2500),
  handlingFee: paise('Handling fee on every order.', 500),
  minimumOrder: paise('Smallest item total that can be ordered.', 4900),
  maxPerItem: z.number().int().min(1).max(50).meta({ description: 'Most units of one pack in a cart.', example: 10 }),
  packWithin: z.number().int().min(1).max(240).nullable().meta({ description: 'Minutes. Packed later = late.', example: 3 }),
  deliverWithin: z.number().int().min(1).max(240).nullable().meta({ description: 'Minutes.', example: 15 }),
  cashOnDelivery: z.boolean(),
  autoPause: z.boolean().meta({ description: 'Make a store inactive when more than 25 orders are waiting there, and active again at 15. Checked every minute.' }),
  alerts: z.object({ late: z.boolean(), stock: z.boolean(), refund: z.boolean(), dailyEmail: z.boolean() }).meta({ description: 'Alert emails, checked every minute, each thing told once. late: store managers. stock: stock keepers. refund: support, and whoever may approve large refunds. dailyEmail: yesterday\'s numbers to managers and owners at 7 am India time. Nobody in that role: the owner or super admin gets it.' }),
  replyTargets: z.object({
    moving: z.number().int().min(1).max(10_000).meta({ description: 'Minutes to answer about an order on its way.' }),
    delivered: z.number().int().min(1).max(10_000),
    other: z.number().int().min(1).max(10_000),
  }),
  refundLimit: paise('Refunds on one order above this need someone with refunds.approve.', 50000),
  commission: z.number().min(0).max(100).meta({ description: 'Percent ZapKart keeps, unless an owner has their own rate.', example: 12 }),
});

/** What the website may see: fees and rules, never the commission or alert switches. */
export const publicSettingsSchema = settingsSchema.pick({
  freeDeliveryFrom: true, deliveryFee: true, handlingFee: true, minimumOrder: true, maxPerItem: true, deliverWithin: true, cashOnDelivery: true,
});

/** What support and refund staff need: the reply targets and the refund limit. No commission or alert switches. */
export const supportSettingsSchema = settingsSchema.pick({ replyTargets: true, refundLimit: true });

/** PATCH: any subset of the fields. */
export const updateSettingsSchema = settingsSchema.partial().refine((body) => Object.keys(body).length > 0, { message: 'Change at least one setting' });

export type Settings = z.infer<typeof settingsSchema>;
export type SettingsUpdate = z.infer<typeof updateSettingsSchema>;
