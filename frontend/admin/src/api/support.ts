/**
 * Support tickets, refunds and replacements, from the API (Phase 7).
 * The server's tickets are turned into the shape the design's Support screens already use (Ticket).
 * Money comes in paise and is shown in rupees. Times come as ISO dates and become numbers.
 */
import { api } from '@/api/client';
import { keepPhotos } from '@/orders/photos';
import type { CatalogProduct, Customer, OrderLine, ProblemType, Ticket, TicketStatus } from '@admin/data/types';
import { customerIdOf, orderDbId, type ApiAdminOrder } from './orders';
import { packKey } from './stores';

/* ------------------------------------------------------------ API shapes */

export interface ApiTicket {
  id: string;
  customer: { id: number; name: string; phone: string | null; email: string | null };
  orderId: string | null;
  store: { id: string; name: string } | null;
  problem: ProblemType;
  status: TicketStatus;
  /** productId and pack: the product slug and size label, as on the order's lines. */
  items: { packId: number; productId: string; name: string; pack: string; quantity: number }[];
  wants: 'refund' | 'replacement' | null;
  upi: string | null;
  assignedTo: number | null;
  assignedName: string | null;
  speed: Ticket['speed'];
  waitingSince: string | null;
  byPhone: boolean;
  storeQuestion: 'asked' | 'answered' | null;
  reopened: boolean;
  createdAt: string;
  solvedAt: string | null;
  messages: { id: string; from: 'shopper' | 'team' | 'note'; byId: number | null; byName: string; text: string; photos: string[]; toStore: boolean; at: string }[];
  events: { label: string; at: string; by: string }[];
}

/* ------------------------------------------------------------ Converters */

const time = (iso: string) => new Date(iso).getTime();
const maybe = (iso: string | null) => (iso ? time(iso) : undefined);
export const ticketDbId = (id: string) => Number(id.replace(/\D/g, ''));

/** A ticket's item → the product and size keys the screens use. Same matching as an order's lines (api/orders). */
export function lineOf(i: ApiTicket['items'][number], products: CatalogProduct[]): OrderLine {
  const k = products.find((p) => p.id === i.productId)?.packs.find((x) => x.dbId === i.packId);
  return { productId: i.productId, packId: k?.id ?? packKey(i.pack), quantity: i.quantity, price: k?.price, name: i.name, packLabel: i.pack, dbPackId: i.packId };
}

export function toTicket(t: ApiTicket, products: CatalogProduct[]): Ticket {
  return {
    id: t.id,
    customerId: customerIdOf(t.customer.id),
    orderId: t.orderId ?? undefined,
    storeId: t.store?.id,
    problem: t.problem,
    lines: t.items.map((i) => lineOf(i, products)),
    wants: t.wants ?? undefined,
    upi: t.upi ?? undefined,
    status: t.status,
    assignedTo: t.assignedTo === null ? undefined : String(t.assignedTo),
    assignedName: t.assignedName ?? undefined,
    createdAt: time(t.createdAt),
    speed: t.speed,
    waitingSince: maybe(t.waitingSince),
    messages: t.messages.map((m) => ({ id: m.id, from: m.from, by: m.byName, text: m.text, photos: m.photos.length ? m.photos : undefined, at: time(m.at), toStore: m.toStore || undefined })),
    events: t.events.map((e) => ({ label: e.label, at: time(e.at), by: e.by })),
    byPhone: t.byPhone || undefined,
    store: t.storeQuestion ?? undefined,
    reopened: t.reopened || undefined,
    solvedAt: maybe(t.solvedAt),
  };
}

/** The shoppers of these tickets, so their names show in the queue. Counts come from their orders. */
export const ticketShoppers = (list: ApiTicket[]): Customer[] => [...new Map(list.map((t) => [t.customer.id, {
  id: customerIdOf(t.customer.id), name: t.customer.name, phone: t.customer.phone ?? '', email: t.customer.email ?? '',
  address: '', area: '', joined: '', pastOrders: 0, pastSpend: 0,
} satisfies Customer])).values()];

/* ----------------------------------------------------------------- Calls */

const path = (id: string) => `/admin/tickets/${ticketDbId(id)}`;

/** Open tickets and the last 30 days of solved ones, for the stores this person may see. */
export const listTickets = () => api<{ tickets: ApiTicket[] }>('/admin/tickets').then((r) => r.tickets);
export const getTicket = (id: string) => api<ApiTicket>(path(id));

/** Photos the team adds: made smaller in the browser, then uploaded. Addresses that are already uploaded stay. */
export async function uploadTicketPhotos(photos: string[]): Promise<string[]> {
  const small = await keepPhotos(photos.filter((p) => p.startsWith('blob:') || p.startsWith('data:')));
  let i = 0;
  return Promise.all(photos.map(async (p) => {
    if (!(p.startsWith('blob:') || p.startsWith('data:'))) return p;
    const form = new FormData();
    form.append('photo', await (await fetch(small[i++])).blob(), 'photo.jpg');
    return api<{ url: string }>('/admin/uploads/tickets', { method: 'POST', body: form }).then((r) => r.url);
  }));
}

export interface NewTicketInput {
  customerDbId: number;
  orderId?: string;
  problem: ProblemType;
  lines: OrderLine[];
  wants?: 'refund' | 'replacement';
  text: string;
  photos: string[];
}

/** A ticket for a phone call. It is yours and in progress. */
export async function createTicket(t: NewTicketInput) {
  const photos = await uploadTicketPhotos(t.photos);
  return api<ApiTicket>('/admin/tickets', {
    method: 'POST',
    body: { customerId: t.customerDbId, orderId: t.orderId, problem: t.problem, items: t.lines.map((l) => ({ packId: l.dbPackId, quantity: l.quantity })), wants: t.wants, text: t.text, photos },
  });
}

export type MessageKind = 'reply' | 'note' | 'store';
export async function sendMessage(id: string, m: { kind: MessageKind; text: string; photos?: string[]; waitForShopper?: boolean }) {
  const photos = m.photos?.length ? await uploadTicketPhotos(m.photos) : [];
  return api<ApiTicket>(`${path(id)}/messages`, { method: 'POST', body: { kind: m.kind, text: m.text, photos, waitForShopper: !!m.waitForShopper } });
}

/** Someone who can answer shoppers. storeIds = the stores they work at (undefined = every store). */
export interface Helper { id: string; name: string; storeIds?: string[] }

/** The real people a ticket can be given to, from the server (not the staff list, which needs staff.view). */
export const listHelpers = async (): Promise<Helper[]> =>
  (await api<{ helpers: { id: number; name: string; storeIds: string[] | null }[] }>('/admin/tickets/helpers')).helpers
    .map((h) => ({ id: String(h.id), name: h.name, storeIds: h.storeIds ?? undefined }));

export const assignTicket = (id: string, staffId: string | undefined) => api<ApiTicket>(`${path(id)}/assign`, { method: 'PATCH', body: { staffId: staffId ? Number(staffId) : null } });
export const solveTicket = (id: string) => api<ApiTicket>(`${path(id)}/solve`, { method: 'POST' });
export const reopenTicket = (id: string) => api<ApiTicket>(`${path(id)}/reopen`, { method: 'POST' });

/* ---------------------------------------------------------------- Refunds */

export interface FixAnswer { order: ApiAdminOrder; replacement: ApiAdminOrder | null }

/** Refund or replace. The server works out the amount; above the limit it waits for an admin. */
export const createFix = (orderId: string, f: { kind: 'refund' | 'replacement'; whole?: boolean; lines: OrderLine[]; ticketId?: string }) =>
  api<FixAnswer>(`/admin/orders/${orderDbId(orderId)}/refunds`, {
    method: 'POST',
    body: { kind: f.kind, whole: !!f.whole, items: f.whole ? [] : f.lines.map((l) => ({ packId: l.dbPackId, quantity: l.quantity })), ticketId: f.ticketId },
  });

/** The fix's id on the order is the server's number as text. */
export const approveFix = (fixId: string) => api<FixAnswer>(`/admin/refunds/${fixId}/approve`, { method: 'POST' });
export const declineFix = (fixId: string, reason: string) => api<ApiAdminOrder>(`/admin/refunds/${fixId}/decline`, { method: 'POST', body: { reason } });
