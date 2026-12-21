import { z } from 'zod';

/** Spaces at the ends removed, and an empty answer counts as "not given". */
const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`);
const optionalText = (max: number) => text(max).optional().transform((v) => v || undefined);

/** What the address form sends. Same fields as the website's form. */
export const addressInputSchema = z.object({
  kind: z.enum(['Home', 'Work', 'Other']).meta({ description: 'The label on the card. "Other" needs a name.' }),
  name: optionalText(40).meta({ description: 'Only for "Other": the shopper\'s own name for it.', example: 'Parents' }),
  house: text(60).min(1, 'Enter your flat or house number').meta({ example: '18' }),
  floor: optionalText(20),
  building: optionalText(120),
  landmark: optionalText(120),
  street: text(200).min(1, 'Enter the street').meta({ description: 'Street under the map pin.', example: '4th Cross' }),
  area: text(100).min(1, 'Pick the area').meta({ description: 'Locality picked on the map.', example: 'HAL 2nd Stage' }),
  pincode: z.string().regex(/^\d{6}$/, 'Enter a 6-digit PIN code').meta({ example: '560008' }),
  receiverName: text(100).min(1, 'Enter a name').meta({ description: 'Who takes the order at the door.', example: 'Sneha Patil' }),
  receiverPhone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number').meta({ example: '9036246914' }),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
}).superRefine((a, ctx) => {
  if (a.kind === 'Other' && !a.name) ctx.addIssue({ code: 'custom', path: ['name'], message: 'Give this address a name' });
});

export const addressSchema = z.object({
  id: z.number().int().meta({ example: 12 }),
  kind: z.enum(['Home', 'Work', 'Other']),
  name: z.string().nullable(),
  house: z.string(),
  floor: z.string().nullable(),
  building: z.string().nullable(),
  landmark: z.string().nullable(),
  street: z.string(),
  area: z.string(),
  pincode: z.string(),
  receiverName: z.string(),
  receiverPhone: z.string(),
  isDefault: z.boolean(),
  label: z.string().meta({ description: 'Shown on the card: the kind, or the name for "Other".', example: 'Home' }),
  line: z.string().meta({ description: 'The whole address in one line, as the rider reads it.', example: '18, 4th Cross, HAL 2nd Stage' }),
});

export const addressListSchema = z.object({ addresses: z.array(addressSchema) });

export type AddressInput = z.infer<typeof addressInputSchema>;
export type AddressView = z.infer<typeof addressSchema>;
