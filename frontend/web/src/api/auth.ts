import { api, ApiError, setAccessToken } from './client';

/** The logged-in shopper, as the API sends it. */
export interface Customer {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  wantsOffers: boolean;
}

/** Log in with a mobile number OR an email. Sign up with everything. The code always goes to the email. */
export type CodeRequest =
  | { mode: 'login'; phone: string }
  | { mode: 'login'; email: string }
  | { mode: 'signup'; firstName: string; lastName: string; phone: string; email: string };

interface Session {
  accessToken: string;
  customer: Customer;
}

/** Step 1: email a 6-digit code. `sentTo` is the email with most of it hidden: "ke•••@gmail.com". */
export const requestCode = (request: CodeRequest) =>
  api<{ sentTo: string; expiresIn: number; resendIn: number }>('/auth/otp/request', { method: 'POST', body: request });

/** Step 2: check the code. On success the shopper is logged in (the API also sets the refresh cookie). */
export async function verifyCode(request: CodeRequest, code: string): Promise<Customer> {
  const session = await api<Session>('/auth/otp/verify', { method: 'POST', body: { ...request, code } });
  setAccessToken(session.accessToken);
  return session.customer;
}

let restoring: Promise<Customer | undefined> | undefined;

/**
 * After a page reload: swap the refresh cookie for a new access token.
 * Gives undefined when nobody is logged in. Two calls at once share one request,
 * because each refresh token works only once.
 */
export function restoreSession(): Promise<Customer | undefined> {
  restoring ??= (async () => {
    try {
      return await refreshOnce();
    } catch (error) {
      // Another tab refreshed at the same moment and already has the new cookie: try once more.
      if (error instanceof ApiError && error.code === 'REFRESH_RACE') {
        await new Promise((resolve) => setTimeout(resolve, 400));
        return await refreshOnce().catch(() => undefined);
      }
      if (error instanceof ApiError && error.status === 401) return undefined;
      throw error; // offline or server trouble: the caller decides
    } finally {
      restoring = undefined;
    }
  })();
  return restoring;
}

async function refreshOnce(): Promise<Customer> {
  const session = await api<Session>('/auth/refresh', { method: 'POST' });
  setAccessToken(session.accessToken);
  return session.customer;
}

/** Ends the session on this device. The page forgets the shopper even if the API can't be reached. */
export async function logOut(): Promise<void> {
  try {
    await api<void>('/auth/logout', { method: 'POST' });
  } finally {
    setAccessToken(undefined);
  }
}
