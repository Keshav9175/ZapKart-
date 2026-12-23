import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AuthCtx, SessionCtx } from './contexts';
import * as auth from '@admin/api/auth';
import type { Me } from '@admin/api/auth';
import { defaultRoles, type Permission, type Role } from '@admin/access/permissions';
import type { Staff, StoreRecord } from '@admin/data/types';
import { useAdmin } from './AdminData';

export interface SessionValue {
  user: Staff;
  role: Role;
  can: (permission: Permission) => boolean;
  /** Stores this person may see. */
  myStores: StoreRecord[];
  /** Chosen in the side bar: one store, or 'all'. */
  storeId: string;
  setStoreId: (id: string) => void;
  /** Stores shown right now: the chosen one, or all of mine. */
  shownStores: StoreRecord[];
  /** The single store in view, when there is one. */
  store: StoreRecord | undefined;
  inScope: (storeId: string) => boolean;
  logOut: () => void;
}

/** checking: asking the API if the browser is still logged in · offline: no answer · out: show the login page · in: logged in. */
export type AuthStatus = 'checking' | 'offline' | 'out' | 'in';

export interface AuthValue {
  status: AuthStatus;
  /** The logged-in person as the API sent it. null when logged out. */
  me: Me | null;
  /** Throws ApiError (wrong password, access off, too many tries, offline). */
  logIn: (email: string, password: string) => Promise<void>;
  logOut: () => void;
  /** After a change to the profile or password: the API's new answer. */
  setMe: (me: Me) => void;
  /** Ask the API again, e.g. after "Try again" on the offline screen. */
  check: () => void;
  storeId: string;
  setStoreId: (id: string) => void;
}

/** The API's staff member, in the shape the design's screens use. */
export function toStaff({ staff }: Me): Staff {
  return {
    id: String(staff.id),
    name: staff.name,
    email: staff.email,
    phone: staff.phone ?? '',
    photo: staff.photoUrl ?? undefined,
    roleId: staff.role.slug,
    storeIds: staff.stores.map((s) => s.slug),
    status: staff.status,
    onShift: staff.onShift,
    lastSeen: 'Active now',
  };
}

/** The role with the permissions the API gave this person. The description comes from the built-in role, when there is one. */
export function toRole({ staff, permissions }: Me): Role {
  const builtIn = defaultRoles.find((r) => r.id === staff.role.slug);
  return {
    id: staff.role.slug,
    name: staff.role.name,
    description: builtIn?.description ?? '',
    scope: staff.role.scope,
    home: staff.role.home,
    permissions,
    builtIn: !!builtIn,
    locked: builtIn?.locked,
  };
}

/** Access tokens work 15 minutes. Get a new one a little before that. */
const REFRESH_EVERY = 12 * 60_000;

export function useAuth(): AuthValue {
  const v = useContext(AuthCtx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>.');
  return v;
}

/** The logged-in person, what they may do, and which store is in view. */
export function useSession(): SessionValue {
  const v = useContext(SessionCtx);
  if (!v) throw new Error('useSession must be used inside <SessionProvider>.');
  return v;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('checking');
  const [me, setMeState] = useState<Me | null>(null);
  const [storeId, setStoreId] = useState('all');
  const lastRefresh = useRef(0);

  // The same answer again (every 12 minutes) keeps the old object, so nothing on screen redraws for it
  const setMe = useCallback((next: Me) => {
    setMeState((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    lastRefresh.current = Date.now();
  }, []);
  const end = useCallback(() => { setMeState(null); setStatus('out'); setStoreId('all'); }, []);

  /** Swap the refresh cookie for a new access token. Logged out when the cookie is missing, expired or revoked. */
  const check = useCallback(() => {
    auth.restore()
      .then((found) => { if (found) { setMe(found); setStatus('in'); } else end(); })
      .catch(() => setStatus((s) => (s === 'in' ? s : 'offline'))); // no answer: keep a working session, else show "can't reach"
  }, [setMe, end]);

  // 1. On page load: is this browser still logged in?
  useEffect(() => { check(); }, [check]);

  // 2. While logged in: a new access token every 12 minutes, and straight away when the tab
  //    comes back after a long sleep (timers stop while a laptop sleeps).
  useEffect(() => {
    if (status !== 'in') return;
    const timer = window.setInterval(check, REFRESH_EVERY);
    const wake = () => { if (document.visibilityState === 'visible' && Date.now() - lastRefresh.current > REFRESH_EVERY) check(); };
    document.addEventListener('visibilitychange', wake);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', wake); };
  }, [status, check]);

  const logIn = useCallback(async (email: string, password: string) => {
    const found = await auth.logIn(email, password);
    setMe(found); setStoreId('all'); setStatus('in');
  }, [setMe]);
  // Must stay the same function: useFailure() and every load on the pages depend on it.
  // A new one would make them all load again and throw away what the person is typing.
  const logOut = useCallback(() => { void auth.logOut().catch(() => undefined); end(); }, [end]);

  const value = useMemo<AuthValue>(() => ({
    status, me, setMe, check, storeId, setStoreId, logIn, logOut,
  }), [status, me, setMe, check, storeId, logIn, logOut]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function SessionProvider({ user, role, children }: { user: Staff; role: Role; children: ReactNode }) {
  const { stores } = useAdmin();
  const { storeId: picked, setStoreId, logOut } = useAuth();
  const value = useMemo<SessionValue>(() => {
    const myStores = role.scope === 'all' ? stores : stores.filter((s) => user.storeIds.includes(s.id));
    const storeId = myStores.length === 1 ? myStores[0].id : myStores.some((s) => s.id === picked) ? picked : 'all';
    const shownStores = storeId === 'all' ? myStores : myStores.filter((s) => s.id === storeId);
    return {
      user, role, myStores, storeId, setStoreId, shownStores, logOut,
      store: storeId === 'all' ? undefined : shownStores[0],
      can: (p) => role.permissions.includes(p),
      inScope: (id) => myStores.some((s) => s.id === id),
    };
  }, [user, role, stores, picked, setStoreId, logOut]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

/** Shows its children only to people with the permission. */
export function Can({ do: permission, children, otherwise = null }: { do: Permission; children: ReactNode; otherwise?: ReactNode }) {
  return useSession().can(permission) ? children : otherwise;
}
