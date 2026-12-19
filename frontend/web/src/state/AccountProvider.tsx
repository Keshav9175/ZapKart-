import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { isPlaced } from '@/checkout/orders';
import { useOrderProgress } from '@/checkout/useOrderProgress';
import { logOut as endSession, restoreSession } from '@/api/auth';
import type { Account, OrderStatus } from '@/data/account';
import { places, storeFor } from '@/data/shop';
import { refundValue } from '@/data/order-rules';
import { replyTime } from '@/data/support';
import { fullName, type AccountMode } from '@/zapkart';
import { AccountContext, logInPath, onAccountPage, type AccountState, type LogInState } from './account-context';
import { loadAccount, saveAccount } from './account-storage';
import { useShop } from './shop-context';

/**
 * Who is logged in, with their details and addresses.
 * Logging in is real (the API). Addresses, orders and requests are still sample data kept in this browser.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const { location, store, changeLocation, setNewShopper, takeOrdered } = useShop();
  const [account, setAccount] = useState<Account | undefined>(loadAccount);
  const [leaving, setLeaving] = useState(false);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const openLogIn = useCallback((mode: AccountMode = 'login') => navigate(logInPath(mode), { state: { from: pathname + search } satisfies LogInState }), [navigate, pathname, search]);
  const logInFor = useCallback((path: string, options?: { replace?: boolean }) => navigate(logInPath('login', path), { replace: options?.replace }), [navigate]);
  if (leaving && !onAccountPage(pathname)) setLeaving(false);

  useEffect(() => { saveAccount(account && { ...account, deliverTo: location.id }); }, [account, location.id]);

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
      },
      () => { /* The API can't be reached: keep what this browser remembers for now. */ },
    );
    return () => { stopped = true; };
  }, []);
  const isNew = account?.isNew;
  useEffect(() => { setNewShopper(isNew); }, [isNew, setNewShopper]);

  const setStatus = useCallback((id: string, status: OrderStatus) => setAccount((a) => a && { ...a, orders: a.orders.map((o) => (o.id !== id ? o : isPlaced(o) ? { ...o, status, times: { ...o.times, [status]: Date.now() }, ...(status === 'out_for_delivery' && { rider: 'Ravi' }) } : { ...o, status })) }), []);
  // Each payment ends once, whatever comes first: the clock or a button
  const ended = useRef(new Set<string>());
  const endPayment = useCallback((id: string, paid: boolean) => {
    const order = account?.orders.find((o) => o.id === id);
    if (!isPlaced(order) || !order.checking || ended.current.has(id)) return;
    ended.current.add(id);
    const next = paid ? { ...order, checking: undefined, placedAt: Date.now() } : { ...order, checking: undefined, unpaid: true, status: 'cancelled' as const };
    setAccount((a) => a && { ...a, orders: a.orders.map((o) => (o.id === id ? next : o)) });
    if (paid) takeOrdered(order.lines);
  }, [account, takeOrdered]);
  const paidLate = useCallback((id: string) => endPayment(id, true), [endPayment]);
  useOrderProgress(account?.orders, setStatus, paidLate);

  const state = useMemo<AccountState>(() => {
    const update = (change: (a: Account) => Account) => setAccount((a) => a && change(a));
    // Keeps the area and the store, forgets the address.
    const forgetAddress = () => changeLocation(places.find((p) => p.pincode === location.pincode) ?? places[0], store);
    return {
      account,
      leaving,
      openLogIn,
      logInFor,
      // The API already checked the code. Addresses and orders start empty until those screens use the API too.
      enter: (user, how, offers = true) => {
        setAccount({ user: user as Account['user'], offers, isNew: how === 'signup', addresses: [], orders: [], requests: [] });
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
        forgetAddress();
      },
      endPayment,
      addOrder: (order) => update((a) => (a.orders.some((o) => o.id === order.id) ? a : { ...a, orders: [order, ...a.orders] })),
      cancelOrder: (id, reason) => update((a) => ({
        ...a,
        orders: a.orders.map((o) => {
          if (o.id !== id || !isPlaced(o)) return o;
          const now = Date.now();
          const back = o.payment === 'cod' ? o.fixes : [...(o.fixes ?? []), { id: `f${now}`, kind: 'refund' as const, lines: [], whole: true, amount: o.bill.total, state: 'sent' as const, askedAt: now }];
          return { ...o, status: 'cancelled' as const, cancelReason: reason, times: { ...o.times, cancelled: now }, fixes: back };
        }),
      })),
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
      saveAddress: (address) => {
        update((a) => {
          const exists = a.addresses.some((x) => x.id === address.id);
          return { ...a, defaultId: a.defaultId ?? address.id, addresses: exists ? a.addresses.map((x) => (x.id === address.id ? address : x)) : [...a.addresses, address] };
        });
        const next = address.id === location.id ? storeFor(address.pincode) : undefined;
        if (next) changeLocation(address, next);
      },
      deleteAddress: (id) => {
        update((a) => {
          const addresses = a.addresses.filter((x) => x.id !== id);
          return { ...a, addresses, defaultId: a.defaultId === id ? addresses.find((x) => storeFor(x.pincode))?.id : a.defaultId };
        });
        if (id === location.id) forgetAddress();
      },
      setDefaultAddress: (id) => update((a) => ({ ...a, defaultId: id })),
    };
  }, [account, leaving, pathname, navigate, openLogIn, logInFor, endPayment, location, store, changeLocation]);

  return <AccountContext.Provider value={state}>{children}</AccountContext.Provider>;
}
