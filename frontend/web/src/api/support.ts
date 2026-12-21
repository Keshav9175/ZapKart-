/**
 * The logged-in shopper's help requests (Phase 7).
 * The API calls them tickets; the website calls them requests. Photos are made smaller in the browser,
 * uploaded one by one (POST /me/uploads), and their addresses go with the request.
 */
import type { ProblemType, RequestStatus, SupportRequest } from '@/data/support';
import { keepPhotos } from '@/orders/photos';
import { authed, lineKeys } from './account';

export interface ApiRequest {
  id: string;
  orderId: string | null;
  problem: ProblemType;
  status: RequestStatus;
  items: { packId: number; productId: string; name: string; pack: string; quantity: number }[];
  wants: 'refund' | 'replacement' | null;
  upi: string | null;
  speed: 'moving' | 'delivered' | 'other';
  replyIn: string;
  createdAt: string;
  messages: { id: string; from: 'shopper' | 'team'; byName: string; text: string; photos: string[]; at: string }[];
}

export function toRequest(t: ApiRequest): SupportRequest {
  return {
    id: t.id,
    orderId: t.orderId ?? undefined,
    problem: t.problem,
    status: t.status,
    lines: t.items.map((i) => ({ ...lineKeys(i.packId, i.pack, i.productId), quantity: i.quantity })),
    wants: t.wants ?? undefined,
    upi: t.upi ?? undefined,
    createdAt: Date.parse(t.createdAt),
    replyIn: t.replyIn,
    messages: t.messages.map((m) => ({ from: m.from, by: m.byName, text: m.text, at: Date.parse(m.at), photos: m.photos.length ? m.photos : undefined })),
  };
}

/** Uploads the chosen photos (blob: or data: addresses) and gives back where they are kept. */
async function upload(photos: string[] = []): Promise<string[]> {
  if (!photos.length) return [];
  const small = await keepPhotos(photos);
  return Promise.all(small.map(async (src) => {
    const form = new FormData();
    form.append('photo', await (await fetch(src)).blob(), 'photo.jpg');
    return authed<{ url: string }>('/me/uploads', { method: 'POST', body: form }).then((r) => r.url);
  }));
}

export const getRequests = () => authed<{ tickets: ApiRequest[] }>('/me/tickets').then((r) => r.tickets.map(toRequest));

export interface NewRequest {
  orderId?: string;
  problem: ProblemType;
  /** The items, as database pack ids. */
  items: { packId: number; quantity: number }[];
  wants?: 'refund' | 'replacement';
  upi?: string;
  text: string;
  photos?: string[];
}

export async function sendRequest(r: NewRequest): Promise<SupportRequest> {
  const photos = await upload(r.photos);
  return toRequest(await authed<ApiRequest>('/me/tickets', { method: 'POST', body: { ...r, photos } }));
}

export async function replyTo(id: string, text: string, photos?: string[]): Promise<SupportRequest> {
  const kept = await upload(photos);
  return toRequest(await authed<ApiRequest>(`/me/tickets/${id}/messages`, { method: 'POST', body: { text, photos: kept } }));
}
