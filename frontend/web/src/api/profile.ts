/** The profile page: name, number, email, offer messages, and deleting the account. */
import { authed } from './account';
import type { Customer } from './auth';

export type NewContact = { phone: string } | { email: string };

export const saveProfile = (changes: Partial<Pick<Customer, 'firstName' | 'lastName' | 'wantsOffers'>>) =>
  authed<Customer>('/me/profile', { method: 'PATCH', body: changes });
/** Step 1: a code. For a new email it goes there; for a new number it goes to the account's email (no SMS). */
export const sendContactCode = (contact: NewContact) =>
  authed<{ sentTo: string; resendIn: number }>('/me/profile/contact/code', { method: 'POST', body: contact });
/** Step 2: the code, then the new number or email is saved. */
export const changeContact = (contact: NewContact, code: string) =>
  authed<Customer>('/me/profile/contact', { method: 'PUT', body: { ...contact, code } });
export const deleteAccount = () => authed<void>('/me/account', { method: 'DELETE' });
