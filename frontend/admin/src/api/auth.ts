/**
 * Staff login, talking to the API's /admin/auth routes.
 * - The access token (works 15 minutes) is kept in memory by the shared api client.
 * - The refresh token is an httpOnly cookie ("zk_staff") that only the browser and the API can see.
 *   After a reload, restore() swaps that cookie for a new access token, so staff stay logged in.
 */
import { api, ApiError, setAccessToken } from '@/api/client';
import type { HomeLayout, Permission, Scope } from '@admin/access/permissions';

/** A staff member as the API sends it. */
export interface ApiStaff {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  photoUrl: string | null;
  status: 'invited' | 'active' | 'off';
  onShift: boolean;
  lastSeenAt: string | null;
  partnerId: number | null;
  role: { id: number; slug: string; name: string; scope: Scope; home: HomeLayout };
  stores: { id: number; slug: string; name: string }[];
}

/** Who is logged in, and everything they may do. */
export interface Me {
  staff: ApiStaff;
  permissions: Permission[];
}

interface Session {
  accessToken: string;
  me: Me;
}

const start = ({ accessToken, me }: Session) => {
  setAccessToken(accessToken);
  return me;
};

/** Email + password. Throws ApiError: WRONG_LOGIN (401), ACCESS_OFF (403), TOO_MANY_REQUESTS (429), OFFLINE. */
export async function logIn(email: string, password: string): Promise<Me> {
  return start(await api<Session>('/admin/auth/login', { method: 'POST', body: { email: email.trim(), password } }));
}

let restoring: Promise<Me | null> | undefined;

/**
 * Uses the refresh cookie to get a new access token. null when there is no valid login.
 * Two calls at the same moment share one request: each refresh replaces the cookie,
 * so a second request with the old cookie would be refused.
 */
export function restore(): Promise<Me | null> {
  restoring ??= api<Session>('/admin/auth/refresh', { method: 'POST' })
    .then(start)
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        setAccessToken(undefined);
        return null;
      }
      throw error; // offline or server error: the caller decides what to show
    })
    .finally(() => { restoring = undefined; });
  return restoring;
}

export async function logOut() {
  try {
    await api<void>('/admin/auth/logout', { method: 'POST' });
  } finally {
    setAccessToken(undefined);
  }
}

/** Always succeeds (204), whether the email has an account or not. */
export const forgotPassword = (email: string) => api<void>('/admin/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });

/** From the "reset password" email link. Throws LINK_EXPIRED (400). */
export const resetPassword = (token: string, password: string) => api<void>('/admin/auth/reset-password', { method: 'POST', body: { token, password } });

/** From the invite email link: the first password. Throws LINK_EXPIRED (400). */
export const acceptInvite = (token: string, password: string) => api<void>('/admin/auth/accept-invite', { method: 'POST', body: { token, password } });

/** Logs out every other device; this one gets a new session. Throws WRONG_PASSWORD (400, field currentPassword). */
export async function changePassword(currentPassword: string, newPassword: string): Promise<Me> {
  return start(await api<Session>('/admin/auth/password', { method: 'POST', body: { currentPassword, newPassword } }));
}

export const updateProfile = (change: { name?: string; phone?: string | null; onShift?: boolean }) =>
  api<Me>('/admin/auth/me', { method: 'PATCH', body: change });

/** `photo`: already square and small (squarePhoto). Replaces the old one. */
export function savePhoto(photo: Blob) {
  const body = new FormData();
  body.append('photo', photo, 'photo.jpg');
  return api<Me>('/admin/auth/me/photo', { method: 'POST', body });
}
export const removePhoto = () => api<Me>('/admin/auth/me/photo', { method: 'DELETE' });

/** Same rule as the API: 10 to 128 characters. */
export const passwordProblem = (password: string) =>
  password.length < 10 ? 'Use at least 10 characters.' : password.length > 128 ? 'Use at most 128 characters.' : '';
