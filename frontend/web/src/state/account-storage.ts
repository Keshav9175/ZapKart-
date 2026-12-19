import type { Account } from '@/data/account';
import type { AccountUser } from '@/zapkart';

/** The account stays in this browser, so a refresh keeps the shopper logged in. Change the number when its shape changes. */
const ACCOUNT = 'zapkart-account-2';
const OLD_NAME = 'zapkart-old-account-name';

export interface SavedAccount extends Account {
  /** Saved address we deliver to now. */
  deliverTo?: string;
}

function read<T>(key: string): T | undefined {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? undefined;
  } catch {
    return undefined;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* A private window may not allow it. Everything still works until a refresh. */ }
}

export const loadAccount = () => read<SavedAccount>(ACCOUNT);
export const saveAccount = (account: SavedAccount | undefined) => write(ACCOUNT, account);

/** The older account is asked for its name only once. */
export const loadOldName = () => read<Pick<AccountUser, 'firstName' | 'lastName'>>(OLD_NAME);
export const saveOldName = (name: Pick<AccountUser, 'firstName' | 'lastName'>) => write(OLD_NAME, name);
