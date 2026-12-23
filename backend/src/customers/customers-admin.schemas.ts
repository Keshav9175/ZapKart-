import { z } from 'zod';

/* The admin's Shoppers page. Money in paise, times as ISO dates. */

export const adminCustomerSchema = z.object({
  id: z.number().int(),
  name: z.string().meta({ example: 'Asha Rao' }),
  photoUrl: z.string().nullable().meta({ description: 'Their profile photo, or null.' }),
  phone: z.string().nullable().meta({ description: 'null without the customers.contact permission.', example: '9876543210' }),
  email: z.string().nullable().meta({ description: 'null without the customers.contact permission.' }),
  address: z.string().nullable().meta({ description: 'The default address. null without customers.contact, or when none is saved.' }),
  area: z.string().nullable().meta({ example: 'Indiranagar' }),
  joinedAt: z.string(),
  orders: z.number().int().meta({ description: 'Orders placed. Free replacements and unpaid orders are left out. Store staff: only orders at their stores.' }),
  spent: z.number().int().meta({ description: 'What those orders came to, without cancelled ones, paise.' }),
  blocked: z.boolean().meta({ description: 'Can log in, but can’t place orders or write reviews.' }),
});
export type AdminCustomer = z.infer<typeof adminCustomerSchema>;
export const adminCustomerListSchema = z.object({ customers: z.array(adminCustomerSchema) });

export const blockSchema = z.object({ blocked: z.boolean() });
export type BlockInput = z.infer<typeof blockSchema>;
