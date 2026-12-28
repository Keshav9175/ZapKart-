import { z } from 'zod';

/*
 * Businesses (partners), stores and stock. The same rules as the admin panel's forms,
 * so a check that passes there passes here, and the docs show exactly what is accepted.
 */

/* ---------- Pieces ---------- */

const id = z.number().int().positive();
const text = (min: number, max: number, empty: string) => z.string().trim().min(min, empty).max(max, `Use at most ${max} characters`);
const email = z.string().trim().toLowerCase().max(190, 'This email is too long').pipe(z.email('Write a full email, like name@shop.example.'));
const mobile = z.string().transform((v) => v.replace(/\s/g, '')).pipe(z.string().regex(/^\d{10}$/, 'Write a 10-digit phone number.'));
/** A store can have a landline with its area code: "080 4011 2201". 10 to 12 digits, spaces allowed. */
const storePhone = z.string().trim().max(16).refine((v) => /^[\d ]+$/.test(v) && /^\d{10,12}$/.test(v.replace(/\s/g, '')), 'Write the store’s phone number (10 to 12 digits).');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 06:30');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-06-30');
export const pincode = z.string().regex(/^[1-9]\d{5}$/, 'A PIN code has 6 digits.');

export const businessKinds = ['Sole owner', 'Partnership', 'LLP', 'Private limited'] as const;
const gst = z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Check the GST number. It has 15 letters and digits.');
const pan = z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Check the PAN. It looks like ABCDE1234F.');
const ifsc = z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z\d]{6}$/, 'Check the IFSC. It looks like HDFC0001234.');
const account = z.string().regex(/^\d{9,18}$/, 'An account number has 9 to 18 digits.');

/* ---------- Requests: businesses ---------- */

const partnerFields = {
  name: text(2, 150, 'Write the business name.'),
  kind: z.enum(businessKinds),
  ownerName: text(2, 100, 'Write the owner’s name.'),
  email: email.meta({ description: 'The owner’s login goes here.' }),
  phone: mobile,
  gst,
  pan,
  fssaiNumber: z.string().regex(/^\d{14}$/, 'A food licence number has 14 digits.'),
  fssaiValidTill: day.meta({ description: 'The day the food licence ends, YYYY-MM-DD. Must not be in the past.' }),
  bankHolder: text(2, 100, 'Write the name on the account.'),
  bankIfsc: ifsc,
  commission: z.number().min(0).max(50, 'It can be 50% at most.').nullable().meta({ description: 'Percent ZapKart keeps. null = the rate in Settings.' }),
};
const panMatchesGst = (b: { gst?: string; pan?: string }) => !b.gst || !b.pan || b.gst.slice(2, 12) === b.pan;
const panRule = { message: 'This PAN doesn’t match the GST number.', path: ['pan'] };

export const partnerInputSchema = z
  .object({
    ...partnerFields,
    commission: partnerFields.commission.default(null),
    bankAccount: account.meta({ description: 'Locked (encrypted) before it is saved. Only the last 4 digits are ever sent back.' }),
  })
  .refine(panMatchesGst, panRule);

export const partnerUpdateSchema = z
  .object({ ...partnerFields, bankAccount: account.meta({ description: 'Leave out to keep the saved account.' }) })
  .partial()
  .refine((b) => Object.keys(b).length > 0, { message: 'Change at least one field' })
  .refine(panMatchesGst, panRule);

/* ---------- Requests: stores ---------- */

const address = z.object({
  building: text(1, 150, 'Write the shop number or building.'),
  street: text(1, 150, 'Write the street or road.'),
  area: text(1, 100, 'Write the area.'),
  landmark: z.string().trim().max(150).default(''),
  pin: pincode,
  city: text(1, 60, 'Write the city.'),
  state: text(1, 60, 'Choose the state.'),
});

const storeFields = {
  name: text(2, 100, 'Write the store name.'),
  phone: storePhone,
  address,
  opensAt: time,
  closesAt: time,
  radiusKm: z.number().min(0.5).max(20),
  etaMinutes: z.number().int().min(5).max(60),
  premises: z.enum(['owned', 'rented']),
  pincodes: z.array(pincode).min(1, 'Add at least one PIN code.').max(50).transform((list) => [...new Set(list)])
    .meta({ description: 'The PIN codes it delivers to. Two stores that are not archived can’t share one.' }),
};
const hoursRule = { message: 'Closing time must be after opening time.', path: ['closesAt'] };

export const storeInputSchema = z
  .object({ partnerId: id.meta({ description: 'The business that owns the store.' }), ...storeFields })
  .refine((b) => b.closesAt > b.opensAt, hoursRule);

export const storeUpdateSchema = z
  .object(storeFields)
  .partial()
  .refine((b) => Object.keys(b).length > 0, { message: 'Change at least one field' })
  .refine((b) => !b.opensAt || !b.closesAt || b.closesAt > b.opensAt, hoursRule);

export const storeStatusSchema = z
  .object({
    action: z.enum(['open', 'pause', 'archive', 'restore']).meta({
      description: 'open: shoppers can order. pause: no new orders for now (needs a reason). archive: hidden from everyone. restore: back from the archive (inactive, or "setting up" if it never opened).',
    }),
    reason: z.string().trim().min(2).max(120).optional(),
  })
  .refine((b) => b.action !== 'pause' || b.reason, { message: 'Say why it is inactive.', path: ['reason'] });

/* ---------- Requests: stock ---------- */

export const stockChangeSchema = z
  .object({
    change: z
      .object({
        kind: z.enum(['receive', 'remove', 'count']).meta({ description: 'receive: add units. remove: take units off (never below 0). count: set the exact number on the shelf.' }),
        amount: z.number().int().min(0).max(100_000),
        reason: z.enum(['Damaged', 'Expired', 'Missing']).optional().meta({ description: 'Why units were removed.' }),
      })
      .refine((c) => c.kind === 'count' || c.amount > 0, { message: 'Use at least 1', path: ['amount'] }),
    reorderAt: z.number().int().min(0).max(10_000).meta({ description: 'Shown as "running low" at or below this.' }),
    undo: z.boolean().meta({ description: 'This change takes back the one before (only changes the log text).' }),
  })
  .partial()
  .refine((b) => b.change || b.reorderAt !== undefined, { message: 'Send a change or reorderAt' });

export const stockBulkSchema = z
  .object({
    kind: z.enum(['receive', 'remove', 'count']).meta({ description: 'The same three as for one item, used for every item in the list.' }),
    reason: z.enum(['Damaged', 'Expired', 'Missing']).optional().meta({ description: 'Why units were removed.' }),
    items: z.array(z.object({ storeId: id, packId: id, amount: z.number().int().min(0).max(100_000) })).min(1).max(500),
    undo: z.boolean().optional().meta({ description: 'This change takes back the one before (only changes the log text).' }),
  })
  .refine((b) => b.kind === 'count' || b.items.every((i) => i.amount > 0), { message: 'Use at least 1', path: ['items'] })
  .refine((b) => new Set(b.items.map((i) => `${i.storeId}/${i.packId}`)).size === b.items.length, { message: 'The same item is in the list twice', path: ['items'] });

export const stockHideSchema = z.object({
  storeId: id,
  packIds: z.array(id).min(1).max(500),
  hidden: z.boolean().meta({ description: 'true: shoppers can’t buy them here, the count is kept. false: on sale again.' }),
});

export const stockListQuery = z.object({
  storeId: z.coerce.number().int().positive().optional().describe('One store. Leave out for every store you can see.'),
});

/* ---------- Responses ---------- */

export const partnerViewSchema = z.object({
  id,
  slug: z.string().meta({ example: 'fresh-basket' }),
  name: z.string(),
  kind: z.string(),
  ownerName: z.string(),
  email: z.string(),
  phone: z.string(),
  gst: z.string().nullable(),
  pan: z.string().nullable(),
  fssaiNumber: z.string().nullable(),
  fssaiValidTill: z.string().nullable(),
  bank: z.object({ holder: z.string().nullable(), last4: z.string().nullable().meta({ example: '1101' }), ifsc: z.string().nullable() }),
  commission: z.number().nullable(),
  login: z.enum(['none', 'invited', 'active', 'off']).meta({ description: 'The owner’s admin login.' }),
  storeCount: z.number(),
  createdAt: z.string(),
});

export const storeViewSchema = z.object({
  id,
  slug: z.string().meta({ example: 'indiranagar' }),
  partnerId: id,
  partnerSlug: z.string().meta({ example: 'fresh-basket' }),
  name: z.string(),
  address: z.object({ building: z.string(), street: z.string(), area: z.string(), landmark: z.string(), pin: z.string(), city: z.string(), state: z.string() }),
  pincodes: z.array(z.string()),
  phone: z.string(),
  opensAt: z.string().meta({ example: '06:00' }),
  closesAt: z.string().meta({ example: '23:30' }),
  radiusKm: z.number(),
  etaMinutes: z.number(),
  status: z.enum(['setup', 'open', 'paused', 'closed']).meta({ description: 'open = active, paused = inactive, closed = archived.' }),
  pauseReason: z.string().nullable(),
  statusBeforeArchive: z.enum(['setup', 'open', 'paused']).nullable(),
  premises: z.enum(['owned', 'rented']).nullable(),
  createdAt: z.string(),
});

export const stockRowSchema = z.object({
  storeId: id,
  packId: id,
  productId: id,
  productSlug: z.string().meta({ example: 'milk' }),
  packLabel: z.string().meta({ example: '500 ml' }),
  stock: z.number(),
  reorderAt: z.number(),
  hidden: z.boolean(),
});

export const publicStoreSchema = z.object({
  id: z.string().meta({ example: 'indiranagar' }),
  name: z.string().meta({ example: 'ZapKart Indiranagar' }),
  pincodes: z.array(z.string()),
  etaMinutes: z.number(),
  open: z.boolean().meta({ description: 'Taking orders right now: active, and inside its hours (India time).' }),
  paused: z.boolean().meta({ description: 'Stopped for now, by the team or by too many waiting orders. Nobody knows when it opens again.' }),
  opensAt: z.string().meta({ example: '06:00' }),
  closesAt: z.string().meta({ example: '23:30' }),
  unavailable: z.array(z.string()).meta({ description: 'Product slugs with no pack on sale at this store.' }),
});

export const publicStockSchema = z.object({
  store: z.string(),
  items: z.array(z.object({ packId: id, stock: z.number().meta({ description: '0 = sold out (or hidden by staff).' }) })),
});

export type PartnerInput = z.infer<typeof partnerInputSchema>;
export type PartnerUpdate = z.infer<typeof partnerUpdateSchema>;
export type PartnerView = z.infer<typeof partnerViewSchema>;
export type StoreInput = z.infer<typeof storeInputSchema>;
export type StoreUpdate = z.infer<typeof storeUpdateSchema>;
export type StoreStatusBody = z.infer<typeof storeStatusSchema>;
export type StoreView = z.infer<typeof storeViewSchema>;
export type StockChange = z.infer<typeof stockChangeSchema>;
export type StockBulk = z.infer<typeof stockBulkSchema>;
export type StockHide = z.infer<typeof stockHideSchema>;
export type StockRow = z.infer<typeof stockRowSchema>;
export type PublicStore = z.infer<typeof publicStoreSchema>;
