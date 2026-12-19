import { useContext, useMemo, useState, type ReactNode } from 'react';
import { AuthCtx, SessionCtx } from './contexts';
import type { Permission, Role } from '@admin/access/permissions';
import type { Staff, StoreRecord } from '@admin/data/types';
import { useAdmin } from './AdminData';

/** What the current screen should pretend, so every state can be looked at. */
export type ScreenState = 'ready' | 'loading' | 'empty' | 'error' | 'offline' | 'crash';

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
  screen: ScreenState;
  setScreen: (s: ScreenState) => void;
}

export interface AuthValue {
  userId: string | null;
  logIn: (id: string) => void;
  logOut: () => void;
  storeId: string;
  setStoreId: (id: string) => void;
  screen: ScreenState;
  setScreen: (s: ScreenState) => void;
}

const KEY = 'zapkart-admin-user';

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

const remembered = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const remember = (id: string | null) => { try { if (id) sessionStorage.setItem(KEY, id); else sessionStorage.removeItem(KEY); } catch { /* private window */ } };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(remembered);
  const [storeId, setStoreId] = useState('all');
  const [screen, setScreen] = useState<ScreenState>('ready');
  const value = useMemo<AuthValue>(() => {
    const change = (id: string | null) => { remember(id); setUserId(id); setStoreId('all'); setScreen('ready'); };
    return { userId, logIn: change, logOut: () => change(null), storeId, setStoreId, screen, setScreen };
  }, [userId, storeId, screen]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function SessionProvider({ user, role, children }: { user: Staff; role: Role; children: ReactNode }) {
  const { stores } = useAdmin();
  const { storeId: picked, setStoreId, logOut, screen, setScreen } = useAuth();
  const value = useMemo<SessionValue>(() => {
    const myStores = role.scope === 'all' ? stores : stores.filter((s) => user.storeIds.includes(s.id));
    const storeId = myStores.length === 1 ? myStores[0].id : myStores.some((s) => s.id === picked) ? picked : 'all';
    const shownStores = storeId === 'all' ? myStores : myStores.filter((s) => s.id === storeId);
    return {
      user, role, myStores, storeId, setStoreId, shownStores, logOut, screen, setScreen,
      store: storeId === 'all' ? undefined : shownStores[0],
      can: (p) => role.permissions.includes(p),
      inScope: (id) => myStores.some((s) => s.id === id),
    };
  }, [user, role, stores, picked, setStoreId, logOut, screen, setScreen]);
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

/** Shows its children only to people with the permission. */
export function Can({ do: permission, children, otherwise = null }: { do: Permission; children: ReactNode; otherwise?: ReactNode }) {
  return useSession().can(permission) ? children : otherwise;
}
