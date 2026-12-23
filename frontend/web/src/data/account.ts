import type { AccountUser, Contact, DeliveryLocation } from '@/zapkart';
import { sampleOrders } from './orders';
import { addresses } from './shop';
import { sampleRequests, type SupportRequest } from './support';

/** Same order statuses as the admin dashboard. */
export type OrderStatus = 'placed' | 'accepted' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
export interface AccountOrder {
  id: string;
  status: OrderStatus;
}
export const isActive = (o: AccountOrder) => o.status !== 'delivered' && o.status !== 'cancelled';

/** A shopper who is logged in: every detail is known, and maybe a photo. */
export type Shopper = Required<Omit<AccountUser, 'photo'>> & Pick<AccountUser, 'photo'>;

export interface Account {
  user: Shopper;
  /** Wants offer messages. Order updates always come. */
  offers: boolean;
  /** Signed up just now. Decides who gets new shopper coupons. */
  isNew: boolean;
  addresses: DeliveryLocation[];
  defaultId?: string;
  orders: AccountOrder[];
  requests: SupportRequest[];
}

/** Sample shopper for the design Preview page only. Real shoppers come from the API. */
export const sampleAccount: Account = {
  user: { firstName: 'Sneha', lastName: 'Patil', phone: '9036246914', email: 'sneha@mail.example' },
  offers: true,
  isNew: false,
  addresses,
  defaultId: 'home',
  orders: sampleOrders,
  requests: sampleRequests,
};

/** Logging in with one of these shows an older account that never gave a name. */
export const oldAccount: Required<Contact> = { phone: '9000000000', email: 'old@mail.example' };
export const isOldAccount = (c: Contact) => c.phone === oldAccount.phone || c.email?.toLowerCase() === oldAccount.email;
