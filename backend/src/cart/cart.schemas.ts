import { z } from 'zod';

const line = z.object({
  packId: z.number().int().positive().meta({ description: 'The size: packs[].id in GET /catalog.', example: 1 }),
  quantity: z.number().int().min(1).max(999).meta({ description: 'More than the "most per item" setting is lowered to it.', example: 2 }),
});

/** PUT /me/cart and POST /me/cart/merge: the whole cart. */
export const cartInputSchema = z.object({
  lines: z.array(line).max(100, 'Your cart is full'),
  couponCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,20}$/, 'This code is not right').nullable().default(null).meta({ example: null }),
});
export type CartInput = z.infer<typeof cartInputSchema>;

export const cartSchema = z.object({
  lines: z.array(line),
  couponCode: z.string().nullable(),
});
export type CartView = z.infer<typeof cartSchema>;
