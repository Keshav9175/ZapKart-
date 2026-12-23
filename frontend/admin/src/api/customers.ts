/**
 * Shoppers, from the API: the Shoppers page, search, and the shopper picker for phone tickets.
 */
import { api } from '@/api/client';
import type { Customer } from '@admin/data/types';
import { customerIdOf, monthYear } from './orders';

interface ApiCustomer {
  id: number;
  name: string;
  photoUrl: string | null;
  /** null = this role can't see contact details. */
  phone: string | null;
  email: string | null;
  address: string | null;
  area: string | null;
  joinedAt: string;
  orders: number;
  /** Paise. */
  spent: number;
  blocked: boolean;
}

const toCustomer = (c: ApiCustomer): Customer => ({
  id: customerIdOf(c.id), name: c.name, photo: c.photoUrl ?? undefined, phone: c.phone ?? '', email: c.email ?? '', address: c.address ?? '', area: c.area ?? '',
  joined: monthYear(c.joinedAt), joinedAt: new Date(c.joinedAt).getTime(), totals: { orders: c.orders, spent: c.spent / 100 }, blocked: c.blocked,
});

export const listCustomers = () => api<{ customers: ApiCustomer[] }>('/admin/customers').then((r) => r.customers.map(toCustomer));

/** `id` is the screens' id ("cu-12"). */
export const blockCustomer = async (id: string, blocked: boolean) =>
  toCustomer(await api<ApiCustomer>(`/admin/customers/${id.replace(/\D/g, '')}`, { method: 'PATCH', body: { blocked } }));
