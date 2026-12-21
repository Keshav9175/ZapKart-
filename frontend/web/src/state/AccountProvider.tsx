import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import * as accountApi from '@/api/account';
import { logOut as endSession, restoreSession } from '@/api/auth';
import { ApiError } from '@/api/client';
import { isPlaced } from '@/checkout/orders';
import { isActive, type Account } from '@/data/account';
import { places, storeFor } from '@/data/shop';
import { refundValue } from '@/data/order-rules';
import { replyTime } from '@/data/support';
import { fullName, useToast, type AccountMode, type DeliveryLocation } from '@/zapkart';
import { AccountContext, logInPath, onAccountPage, type AccountState, type LogInState } from './account-context';
import { loadAccount, saveAccount } from './account-storage';
import { useShop } from './shop-context';

/** While an order is on its way (or its payment is being checked), ask the API this often. */
const POLL_MS = 15_000;

/**
 * Who is logged in, with their details, addresses and orders.
 * Logging in, addresses and orders use the API. Support requests are still sample data kept in this browser (Support phase).
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const { location, store, changeLocation, setShopper } = useShop();
  const [account, setAccount] = useState<Account | undefined>(loadAccount);
  const [leaving, setLeaving] = useState(false);
  const [synced, setSynced] = useState(false);
  const { toast } = useToast();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const openLogIn = useCallback((mode: AccountMode = 'login') => navigate(logInPath(mode), { state: { from: pathname + search } satisfies LogInState }), [navigate, pathname, search]);
  const logInFor = useCallback((path: string, options?: { replace?: boolean }) => navigate(logInPath('login', path), { replace: options?.replace }), [navigate]);
  if (leaving && !onAccountPage(pathname)) setLeaving(false);
  // The address in use right now, read after an API answer arrives (the render that sent it may be old by then)
  const here = useRef(location);
  here.current = location;

  useEffect(() => { saveAccount(account && { ...account, deliverTo: location.id }); }, [account, location.id]);

  /** Addresses and orders from the API. The browser's copy is only a cache for the first paint. */
  const sync = useCallback(async () => {
    try {
      const [addresses, orders] = await Promise.all([accountApi.getAddresses(), accountApi.getOrders()]);
      setAccount((a) => a && {
        ...a,
        addresses: addresses.map(accountApi.toLocation),
        defaultId: addresses.find((x) => x.isDefault)?.id.toString(),
        orders,
      });
      setSynced(true);
    } catch (error) {
      // Logged out meanwhile: forget the shopper. Offline: keep what this browser remembers.
      if (error instanceof ApiError && error.status === 401) setAccount(undefined);
    }
  }, []);

  // After a reload: ask the API if the login is still good (the refresh cookie), and get fresh details.
  // Only when this browser remembers a login, so guests don't make a request on every page.
  useEffect(() => {
    if (!loadAccount()) return;
    let stopped = false;
    restoreSession().then(
      (customer) => {
        if (stopped) return;
        if (!customer) return setAccount(undefined); // logged out, or the login ran out
        const user = { firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, email: customer.email };
        setAccount((a) => (a && a.user.phone === customer.phone
          ? { ...a, user, offers: customer.wantsOffers }
          : { user, offers: customer.wantsOffers, isNew: false, addresses: [], orders: [], requests: [] }));
        void sync();
      },
      () => { /* The API can't be reached: keep what this browser remembers for now. */ },
    );
    return () => { stopped = true; };
  }, [sync]);
  // Coupon rules depend on the shopper's orders: tell the cart who is logged in and what they ordered
  const shopperKey = synced && account ? `${account.user.email}|${account.orders.map((o) => `${o.id}:${o.status}`).join(',')}` : undefined;
  useEffect(() => { setShopper(shopperKey); }, [shopperKey, setShopper]);

  // Orders move as the store works on them: look again while one is on its way
  const moving = account?.orders.some((o) => isActive(o) || (isPlaced(o) && o.checking)) ?? false;
  useEffect(() => {
    if (!moving) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void sync(); }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [moving, sync]);

  const state = useMemo<AccountState>(() => {
    const update = (change: (a: Account) => Account) => setAccount((a) => a && change(a));
    // Keeps the area and the store, forgets the address.
    const forgetAddress = () => changeLocation(places.find((p) => p.pincode === location.pincode) ?? places[0], store);
    const failed = (title: string, error: unknown) => toast({ title, text: error instanceof Error ? error.message : 'Try again in a moment.' });
    return {
      account,
      leaving,
      synced,
      openLogIn,
      logInFor,
      // The API already checked the code. Addresses and orders come from the API straight after.
      enter: (user, how, offers = true) => {
        setAccount({ user: user as Account['user'], offers, isNew: how === 'signup', addresses: [], orders: [], requests: [] });
        setSynced(false);
        void sync();
      },
      // Every real account has a name (sign up asks for it), so it is never asked after the code.
      needsName: () => false,
      logOut: () => {
        endSession().catch(() => { /* Offline: the page forgets the shopper anyway. */ });
        if (onAccountPage(pathname)) {
          setLeaving(true);
          navigate('/');
        }
        setAccount(undefined);
        setSynced(false);
        forgetAddress();
      },
      putOrder: (order) => update((a) => ({ ...a, orders: a.orders.some((o) => o.id === order.id) ? a.orders.map((o) => (o.id === order.id ? order : o)) : [order, ...a.orders] })),
      cancelOrder: async (id, reason) => {
        const order = await accountApi.cancelOrder(id, reason);
        update((a) => ({ ...a, orders: a.orders.map((o) => (o.id === id ? order : o)) }));
      },
      sendRequest: ({ text, photos, ...request }) => {
        const now = Date.now();
        const id = `TK-${Math.max(1041, ...(account?.requests ?? []).map((r) => Number(r.id.slice(3)))) + 1}`;
        const { orderId, wants, lines, upi } = request;
        update((a) => ({
          ...a,
          requests: [{ ...request, id, status: 'new', createdAt: now, replyIn: replyTime(a.orders.find((o) => o.id === orderId)?.status), messages: [{ from: 'shopper', by: fullName(a.user), text, photos, at: now }] }, ...a.requests],
          orders: !wants ? a.orders : a.orders.map((o) => (o.id === orderId && isPlaced(o) ? { ...o, fixes: [...(o.fixes ?? []), { id: `f${now}`, kind: wants, lines, amount: refundValue(o, lines), state: 'checking' as const, askedAt: now, requestId: id, upi }] } : o)),
        }));
        return id;
      },
      replyTo: (id, text, photos) => update((a) => ({
        ...a,
        requests: a.requests.map((r) => (r.id === id ? { ...r, status: r.status === 'new' ? 'new' : 'progress', messages: [...r.messages, { from: 'shopper', by: fullName(a.user), text, photos, at: Date.now() }] } : r)),
      })),
      updateUser: (next) => update((a) => ({ ...a, user: { ...a.user, ...next } })),
      setOffers: (offers) => update((a) => ({ ...a, offers })),
      // Shown at once, then swapped for the server's copy (a new address gets its real id)
      saveAddress: async (address) => {
        const before = account?.addresses;
        const put = (a: Account, next: DeliveryLocation, old = address.id) => {
          const exists = a.addresses.some((x) => x.id === old);
          return { ...a, addresses: exists ? a.addresses.map((x) => (x.id === old ? next : x)) : [...a.addresses, next] };
        };
        update((a) => put(a, address));
        try {
          const saved = await accountApi.saveAddress(address);
          const next = accountApi.toLocation(saved);
          update((a) => ({ ...put(a, next), defaultId: saved.isDefault ? next.id : a.defaultId }));
          // The shop delivers to this address now: follow its new id and its store
          const shopNext = storeFor(next.pincode);
          if (here.current.id === address.id && shopNext) changeLocation(next, shopNext);
          return true;
        } catch (error) {
          update((a) => ({ ...a, addresses: before ?? a.addresses }));
          failed('The address wasn’t saved', error);
          return false;
        }
      },
      deleteAddress: async (id) => {
        try {
          await accountApi.deleteAddress(id);
        } catch (error) {
          failed('The address wasn’t deleted', error);
          throw error;
        }
        await sync(); // the server picks the next default
        if (id === here.current.id) forgetAddress();
      },
      setDefaultAddress: async (id) => {
        const was = account?.defaultId;
        update((a) => ({ ...a, defaultId: id }));
        try {
          await accountApi.makeDefault(id);
        } catch (error) {
          update((a) => ({ ...a, defaultId: was }));
          failed('Your default address didn’t change', error);
          throw error;
        }
      },
    };
  }, [account, leaving, synced, pathname, navigate, openLogIn, logInFor, location, store, changeLocation, sync, toast]);

  return <AccountContext.Provider value={state}>{children}</AccountContext.Provider>;
}
