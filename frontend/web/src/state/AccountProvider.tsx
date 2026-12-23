import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import * as accountApi from '@/api/account';
import * as supportApi from '@/api/support';
import { logOut as endSession, restoreSession, type Customer } from '@/api/auth';
import * as profileApi from '@/api/profile';
import { ApiError } from '@/api/client';
import { isPlaced } from '@/checkout/orders';
import { isActive, type Account } from '@/data/account';
import { places, storeFor } from '@/data/shop';
import type { SupportRequest } from '@/data/support';
import { useToast, type AccountMode, type DeliveryLocation } from '@/zapkart';
import { AccountContext, logInPath, onAccountPage, type AccountState, type LogInState } from './account-context';
import { loadAccount, saveAccount } from './account-storage';
import { useShop } from './shop-context';

const userOf = ({ firstName, lastName, phone, email, photoUrl }: Customer): Account['user'] => ({ firstName, lastName, phone, email, photo: photoUrl ?? undefined });

/** While an order is on its way, its payment is being checked, or a request is open, ask the API this often. */
const POLL_MS = 15_000;

/**
 * Who is logged in, with their details, addresses, orders and help requests. All of it comes from the API;
 * the browser keeps a copy only for the first paint.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const shop = useShop();
  const { location, store, changeLocation, setShopper, linkCart, unlinkCart } = shop;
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
  const shopNow = useRef(shop);
  shopNow.current = shop;

  /** Nobody picked an area yet: go to where the last order went, or else to the default address. Never when that empties the cart. */
  const guessPlace = useCallback((saved: DeliveryLocation[], defaultId: string | undefined, orders: Account['orders']) => {
    const { placeChosen, missingAt, changeLocation: go } = shopNow.current;
    if (placeChosen) return;
    const last = orders.filter(isPlaced).sort((a, b) => b.placedAt - a.placedAt)[0]?.address;
    const place = saved.find((a) => last && a.pincode === last.pincode && a.line === last.line) ?? saved.find((a) => a.pincode === last?.pincode) ?? saved.find((a) => a.id === defaultId);
    const next = place && storeFor(place.pincode);
    if (place && next && !missingAt(next).length) go(place, next);
  }, []);

  useEffect(() => { saveAccount(account && { ...account, deliverTo: location.id }); }, [account, location.id]);

  /** Addresses, orders and requests from the API. The browser's copy is only a cache for the first paint. */
  const sync = useCallback(async () => {
    try {
      const [addresses, orders, requests] = await Promise.all([accountApi.getAddresses(), accountApi.getOrders(), supportApi.getRequests()]);
      const saved = addresses.map(accountApi.toLocation);
      const defaultId = addresses.find((x) => x.isDefault)?.id.toString();
      guessPlace(saved, defaultId, orders);
      setAccount((a) => a && {
        ...a,
        addresses: saved,
        defaultId,
        orders,
        requests,
      });
      setSynced(true);
    } catch (error) {
      // Logged out meanwhile: forget the shopper. Offline: keep what this browser remembers.
      if (error instanceof ApiError && error.status === 401) { setAccount(undefined); void unlinkCart(); }
    }
  }, [unlinkCart, guessPlace]);

  // After a reload: ask the API if the login is still good (the refresh cookie), and get fresh details.
  // Only when this browser remembers a login, so guests don't make a request on every page.
  useEffect(() => {
    if (!loadAccount()) return;
    let stopped = false;
    restoreSession().then(
      (customer) => {
        if (stopped) return;
        if (!customer) { setAccount(undefined); void unlinkCart(); return; } // logged out, or the login ran out
        const user = userOf(customer);
        void linkCart(customer.id);
        setAccount((a) => (a && a.user.phone === customer.phone
          ? { ...a, user, offers: customer.wantsOffers }
          : { user, offers: customer.wantsOffers, isNew: false, addresses: [], orders: [], requests: [] }));
        void sync();
      },
      () => { /* The API can't be reached: keep what this browser remembers for now. */ },
    );
    return () => { stopped = true; };
  }, [sync, linkCart, unlinkCart]);
  // Coupon rules depend on the shopper's orders: tell the cart who is logged in and what they ordered
  const shopperKey = synced && account ? `${account.user.email}|${account.orders.map((o) => `${o.id}:${o.status}`).join(',')}` : undefined;
  useEffect(() => { setShopper(shopperKey); }, [shopperKey, setShopper]);

  // Orders move as the store works on them, and the team answers requests: look again while either is going on
  const moving = (account?.orders.some((o) => isActive(o) || (isPlaced(o) && o.checking)) || account?.requests.some((r) => r.status !== 'solved')) ?? false;
  useEffect(() => {
    if (!moving) return;
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void sync(); }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [moving, sync]);

  const state = useMemo<AccountState>(() => {
    const update = (change: (a: Account) => Account) => setAccount((a) => a && change(a));
    // Keeps the area and the store, forgets the address.
    const forgetAddress = () => changeLocation(places.find((p) => p.pincode === location.pincode) ?? { id: `area-${location.pincode}`, label: location.details?.area ?? location.pincode, line: location.pincode, pincode: location.pincode }, store);
    const failed = (title: string, error: unknown) => toast({ title, text: error instanceof Error ? error.message : 'Try again in a moment.' });
    const leave = () => {
      // The cart's last change goes out first: after logging out it can't be saved any more
      void unlinkCart().then(endSession).catch(() => { /* Offline: the page forgets the shopper anyway. */ });
      if (onAccountPage(pathname)) {
        setLeaving(true);
        navigate('/');
      }
      setAccount(undefined);
      setSynced(false);
      forgetAddress();
    };
    return {
      account,
      leaving,
      synced,
      openLogIn,
      logInFor,
      // The API already checked the code. Addresses and orders come from the API straight after.
      enter: (customer, how) => {
        setAccount({ user: userOf(customer), offers: customer.wantsOffers, isNew: how === 'signup', addresses: [], orders: [], requests: [] });
        setSynced(false);
        void linkCart(customer.id);
        void sync();
      },
      // Every real account has a name (sign up asks for it), so it is never asked after the code.
      needsName: () => false,
      logOut: leave,
      putOrder: (order) => update((a) => ({ ...a, orders: a.orders.some((o) => o.id === order.id) ? a.orders.map((o) => (o.id === order.id ? order : o)) : [order, ...a.orders] })),
      cancelOrder: async (id, reason) => {
        const order = await accountApi.cancelOrder(id, reason);
        update((a) => ({ ...a, orders: a.orders.map((o) => (o.id === id ? order : o)) }));
      },
      // The team decides refunds: a request only says what the shopper would like
      sendRequest: async ({ lines, ...request }) => {
        const items = lines.map((l) => ({ packId: accountApi.packIdOf(l.productId, l.packId) ?? 0, quantity: l.quantity }));
        const saved = await supportApi.sendRequest({ ...request, items });
        update((a) => ({ ...a, requests: [saved, ...a.requests.filter((r) => r.id !== saved.id)] }));
        return saved;
      },
      replyTo: async (id, text, photos) => {
        const saved = await supportApi.replyTo(id, text, photos);
        update((a) => ({ ...a, requests: a.requests.map((r): SupportRequest => (r.id === id ? saved : r)) }));
      },
      saveName: async (name) => {
        const saved = await profileApi.saveProfile(name);
        update((a) => ({ ...a, user: userOf(saved) }));
      },
      saveContact: async (contact, code) => {
        const saved = await profileApi.changeContact(contact, code);
        update((a) => ({ ...a, user: userOf(saved) }));
      },
      savePhoto: async (photo) => {
        const saved = await (photo ? profileApi.savePhoto(photo) : profileApi.removePhoto());
        update((a) => ({ ...a, user: userOf(saved) }));
      },
      setOffers: async (offers) => {
        update((a) => ({ ...a, offers }));
        try {
          await profileApi.saveProfile({ wantsOffers: offers });
        } catch (error) {
          update((a) => ({ ...a, offers: !offers }));
          failed('Offer messages didn’t change', error);
        }
      },
      deleteAccount: async () => {
        await profileApi.deleteAccount();
        leave();
      },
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
  }, [account, leaving, synced, pathname, navigate, openLogIn, logInFor, location, store, changeLocation, sync, toast, linkCart, unlinkCart]);

  return <AccountContext.Provider value={state}>{children}</AccountContext.Provider>;
}
