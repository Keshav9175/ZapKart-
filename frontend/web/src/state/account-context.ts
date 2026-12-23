import { createContext, useContext } from 'react';
import type { Account, AccountOrder } from '@/data/account';
import type { SupportRequest } from '@/data/support';
import type { Customer } from '@/api/auth';
import type { NewContact } from '@/api/profile';
import type { AccountMode, Contact, DeliveryLocation } from '@/zapkart';

export interface AccountState {
  /** Undefined for a guest. */
  account?: Account;
  /** Logging out right now: account pages stay quiet until Home shows. */
  leaving: boolean;
  /** Addresses and orders came from the API at least once since the page opened. Until then, show a loader, not "not found". */
  synced: boolean;
  /** Goes to the log in (or sign up) page. Afterwards the shopper comes back to this page. */
  openLogIn: (mode?: AccountMode) => void;
  /** Goes to the log in page. Afterwards the shopper goes to `path`. `replace` when this page cannot be seen as a guest. */
  logInFor: (path: string, options?: { replace?: boolean }) => void;
  /** Called after the API checked the code. */
  enter: (customer: Customer, mode: AccountMode) => void;
  /** Older account without a name that was not asked yet. */
  needsName: (contact: Contact) => boolean;
  logOut: () => void;
  /** Saves the name. Throws ApiError. */
  saveName: (name: Pick<Customer, 'firstName' | 'lastName'>) => Promise<void>;
  /** Saves a new number or email with the code that was sent for it. Throws ApiError (wrong code, taken). */
  saveContact: (contact: NewContact, code: string) => Promise<void>;
  /** A new profile photo, or null to take it off. Throws ApiError. */
  savePhoto: (photo: Blob | null) => Promise<void>;
  /** Shown at once, and put back (with a toast) if the API said no. */
  setOffers: (on: boolean) => Promise<void>;
  /** Deletes the account on the server, then logs out here. Throws ApiError (an order is on its way). */
  deleteAccount: () => Promise<void>;
  /** Puts a new order first, or replaces the one with the same number. */
  putOrder: (order: AccountOrder) => void;
  /** Money paid online goes back by itself. Throws ApiError (already packed, offline). */
  cancelOrder: (id: string, reason: string) => Promise<void>;
  /** Sends a new support request. Gives back its number. */
  /** Sends a help request to the API. Gives back the request as saved (its number and reply time). */
  sendRequest: (request: Pick<SupportRequest, 'orderId' | 'problem' | 'lines' | 'wants' | 'upi'> & { text: string; photos?: string[] }) => Promise<SupportRequest>;
  /** Writing to a solved request opens it again. */
  replyTo: (id: string, text: string, photos?: string[]) => Promise<void>;
  /** Adds the address, or changes the one with the same id. false (with a toast) if the API said no. */
  saveAddress: (address: DeliveryLocation) => Promise<boolean>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
}

export const AccountContext = createContext<AccountState | null>(null);

export function useAccount(): AccountState {
  const state = useContext(AccountContext);
  if (!state) throw new Error('useAccount must be used inside <AccountProvider>');
  return state;
}

/** Address of the log in or sign up page. `next` is where to go afterwards. */
export const logInPath = (mode: AccountMode = 'login', next?: string) => `/${mode}${next ? `?next=${encodeURIComponent(next)}` : ''}`;

/** Where log in came from, kept in the history entry of the log in page. */
export interface LogInState {
  from?: string;
}

/** On /account or a page under it. */
export const onAccountPage = (path: string) => /^\/account(\/|$)/.test(path);
