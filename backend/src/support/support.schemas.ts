import { z } from 'zod';
import { orderNumber, ticketNumber } from '../orders/orders.schemas.js';

export const problems = ['missing', 'wrong', 'damaged', 'late', 'payment', 'other'] as const;
export const ticketStatuses = ['new', 'progress', 'waiting', 'solved'] as const;
export type Problem = (typeof problems)[number];
export type TicketStatus = (typeof ticketStatuses)[number];
/** Problems about items: they ask which items, and whether the shopper wants a refund or a replacement. */
export const itemProblems: Problem[] = ['missing', 'wrong', 'damaged'];

/** Same rule as the website's upiError. */
const upi = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}$/i, 'Enter a UPI ID like name@bank').max(60);
const photos = z.array(z.url().max(500)).max(4).default([])
  .meta({ description: 'Addresses from POST /me/uploads (shoppers) or POST /admin/uploads/tickets (team). Up to 4.' });
const items = z.array(z.object({
  packId: z.number().int().positive().meta({ description: 'The size, as on the order’s lines (lines[].packId).', example: 7 }),
  quantity: z.number().int().min(1).max(50),
})).max(50);

const ticketBase = z.object({
  problem: z.enum(problems),
  items: items.default([]).meta({ description: 'Needed for missing, wrong and damaged: which items, and how many of each.' }),
  wants: z.enum(['refund', 'replacement']).optional().meta({ description: 'For problems about items.' }),
  upi: upi.optional().meta({ description: 'Where a cash order’s refund goes.', example: 'sneha@okaxis' }),
  text: z.string().trim().min(1, 'Tell us what happened').max(500).meta({ example: 'One atta bag was torn.' }),
  photos,
});

const needsItems = (b: { problem: Problem; items: unknown[] }, ctx: z.RefinementCtx) => {
  if (itemProblems.includes(b.problem) && !b.items.length) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Choose at least one item' });
};

/* ------------------------------------------------------------ shopper: in */

export const newTicketSchema = ticketBase.extend({
  orderId: orderNumber.optional().meta({ description: 'The order it is about. Leave out for account or general questions.', example: 'ZK-10001' }),
}).superRefine(needsItems);

const messageText = z.string().trim().max(1000).default('');
export const shopperMessageSchema = z.object({ text: messageText, photos }).refine((b) => b.text || b.photos.length, { path: ['text'], message: 'Write a message' });

/* ------------------------------------------------------------- admin: in */

export const adminNewTicketSchema = ticketBase.extend({
  customerId: z.number().int().positive().meta({ description: 'The shopper who called.', example: 3 }),
  orderId: orderNumber.optional(),
}).superRefine(needsItems);

export const adminMessageSchema = z.object({
  kind: z.enum(['reply', 'note', 'store']).meta({ description: 'reply: to the shopper (tickets.reply) · note: only the team sees it (tickets.note) · store: a note that asks the store something (tickets.reply).' }),
  text: messageText,
  photos,
  waitForShopper: z.boolean().default(false).meta({ description: 'A reply that asks the shopper something: the ticket waits for them.' }),
}).refine((b) => b.text || (b.kind === 'reply' && b.photos.length), { path: ['text'], message: 'Write a message' });

export const assignSchema = z.object({
  staffId: z.number().int().positive().nullable().meta({ description: 'Someone who can reply to shoppers, or null for nobody.', example: 2 }),
});

export const ticketListQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30).meta({ description: 'Solved tickets of the last N days. Open ones always come.' }),
});

/* ----------------------------------------------------------- refunds: in */

export const newFixSchema = z.object({
  kind: z.enum(['refund', 'replacement']),
  whole: z.boolean().default(false).meta({ description: 'Refund everything left, with delivery and handling. Refunds only.' }),
  items: items.default([]).meta({ description: 'Which items, when not whole.' }),
  ticketId: ticketNumber.optional().meta({ description: 'The ticket it belongs to.', example: 'TK-1001' }),
  upi: upi.optional().meta({ description: 'Cash orders: where the money goes. The ticket’s UPI ID is used when left out.' }),
}).superRefine((b, ctx) => {
  if (b.kind === 'replacement' && b.whole) ctx.addIssue({ code: 'custom', path: ['whole'], message: 'Choose the items to send again' });
  if (!b.whole && !b.items.length) ctx.addIssue({ code: 'custom', path: ['items'], message: 'Choose at least one item' });
});

export const declineSchema = z.object({
  reason: z.string().trim().min(3, 'Say why').max(200).meta({ example: 'We need a photo first' }),
});

/* ------------------------------------------------------------------ out */

const itemOut = z.object({
  packId: z.number().int(),
  productId: z.string().meta({ description: 'Product slug, as on the order’s lines.', example: 'lemon' }),
  name: z.string().meta({ example: 'Lemons' }),
  pack: z.string().meta({ example: '4 pieces' }),
  quantity: z.number().int(),
});

export const shopperTicketSchema = z.object({
  id: z.string().meta({ example: 'TK-1001' }),
  orderId: z.string().nullable(),
  problem: z.enum(problems),
  status: z.enum(ticketStatuses).meta({ description: 'waiting: the team asked the shopper something.' }),
  items: z.array(itemOut),
  wants: z.enum(['refund', 'replacement']).nullable(),
  upi: z.string().nullable(),
  speed: z.enum(['moving', 'delivered', 'other']).meta({ description: 'Which reply promise counts (settings.replyTargets).' }),
  replyIn: z.string().meta({ description: 'How soon the team answers, in words, from the reply times in settings.', example: '1 hour' }),
  createdAt: z.string(),
  messages: z.array(z.object({
    id: z.string(), from: z.enum(['shopper', 'team']), byName: z.string().meta({ description: 'The shopper’s name, or the first name of the person who answered.' }),
    text: z.string(), photos: z.array(z.string()), at: z.string(),
  })).meta({ description: 'Oldest first. Private notes never come here.' }),
});

export const adminTicketSchema = z.object({
  id: z.string(),
  customer: z.object({ id: z.number().int(), name: z.string(), phone: z.string().nullable(), email: z.string().nullable() }),
  orderId: z.string().nullable(),
  store: z.object({ id: z.string(), name: z.string() }).nullable(),
  problem: z.enum(problems),
  status: z.enum(ticketStatuses),
  items: z.array(itemOut),
  wants: z.enum(['refund', 'replacement']).nullable(),
  upi: z.string().nullable(),
  assignedTo: z.number().int().nullable().meta({ description: 'staff.id' }),
  assignedName: z.string().nullable().meta({ example: 'Sam Support' }),
  speed: z.enum(['moving', 'delivered', 'other']),
  waitingSince: z.string().nullable().meta({ description: 'The shopper wrote and nobody answered yet: the reply clock runs from here.' }),
  byPhone: z.boolean(),
  storeQuestion: z.enum(['asked', 'answered']).nullable(),
  reopened: z.boolean(),
  createdAt: z.string(),
  solvedAt: z.string().nullable(),
  messages: z.array(z.object({
    id: z.string(), from: z.enum(['shopper', 'team', 'note']), byId: z.number().int().nullable(), byName: z.string(),
    text: z.string(), photos: z.array(z.string()), toStore: z.boolean(), at: z.string(),
  })),
  events: z.array(z.object({ label: z.string(), at: z.string(), by: z.string() })),
});

export const helperListSchema = z.object({
  helpers: z.array(z.object({
    id: z.number().int(), name: z.string(),
    storeIds: z.array(z.string()).nullable().meta({ description: 'Store slugs they work at. null = every store.' }),
  })),
});
export const shopperTicketListSchema = z.object({ tickets: z.array(shopperTicketSchema) });
export const adminTicketListSchema = z.object({ tickets: z.array(adminTicketSchema) });
export const photoSchema = z.object({ url: z.string() });

export type NewTicket = z.infer<typeof newTicketSchema>;
export type AdminNewTicket = z.infer<typeof adminNewTicketSchema>;
export type ShopperMessage = z.infer<typeof shopperMessageSchema>;
export type AdminMessage = z.infer<typeof adminMessageSchema>;
export type ShopperTicket = z.infer<typeof shopperTicketSchema>;
export type AdminTicket = z.infer<typeof adminTicketSchema>;
export type NewFix = z.infer<typeof newFixSchema>;
export type TicketListQuery = z.infer<typeof ticketListQuerySchema>;
