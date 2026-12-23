import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getStoreStock } from '@/api/catalog';
import { ApiError } from '@/api/client';
import { getMyCoupons, type MyCoupons } from '@/api/account';
import { getCoupon, getCoupons } from '@/api/offers';
import { catalog, refreshStores } from '@/data/catalog';
import { billRules, findCategory, findProduct, firstPlace, maxPerItem, noStore, places, storeFor, stores } from '@/data/shop';
import { computeBill } from '@/zapkart/store/format';
import { couponProblem, shownCoupons } from '@/zapkart/store/offers';
import type { CartLine, Coupon, DeliveryLocation, Pack, Product, StoreBranch } from '@/zapkart/store/types';
import { loadAccount, loadArea, saveArea } from './account-storage';
import type { Entry } from './cart-storage';
import { ShopContext, type CartChange, type ShopState } from './shop-context';
import { useSavedCart } from './useSavedCart';

/** Where we delivered last time: the saved address, or else the area. undefined for a new visitor. */
function lastPlace(): DeliveryLocation | undefined {
  const account = loadAccount();
  return [account?.addresses.find((a) => a.id === account.deliverTo), loadArea()].find((p) => p && storeFor(p.pincode));
}

/** Cart, coupons, store and delivery location for the whole website. useSavedCart keeps the cart. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const { entries, setEntries, coupon: code, setCoupon, linkCart, unlinkCart } = useSavedCart();
  const [last] = useState(lastPlace);
  const [location, setLocation] = useState<DeliveryLocation>(last ?? firstPlace);
  const [placeChosen, setPlaceChosen] = useState(Boolean(last));
  const [store, setStore] = useState<StoreBranch>(() => storeFor(location.pincode) ?? stores[0] ?? noStore);
  // "productSlug/packKey" → units, for the store it was loaded for. Numbers of another store are never used.
  const [loaded, setLoaded] = useState<{ storeId: string; units: Map<string, number> } | null>(null);
  const stock = loaded?.storeId === store.id ? loaded.units : null;

  // The chosen store's stock: loaded when the store changes, and again when the shopper comes back to the tab.
  useEffect(() => {
    if (!store.id) return;
    let live = true;
    const load = () => getStoreStock(store.id).then(
      ({ items }) => { if (live) setLoaded({ storeId: store.id, units: new Map(items.flatMap((i) => { const key = catalog.packs.get(i.packId); return key ? [[key, i.stock] as const] : []; })) }); },
      () => { /* keep the last numbers; the server checks stock again at checkout */ },
    );
    void load();
    const again = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', again);
    return () => { live = false; document.removeEventListener('visibilitychange', again); };
  }, [store.id]);
  // A store can stop taking orders, or start again, while the page is open: asked again once a minute and on coming back to the tab.
  useEffect(() => {
    let live = true;
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      refreshStores().then((list) => {
        if (live) setStore((now) => { const fresh = list.find((s) => s.id === now.id); return !fresh || JSON.stringify(fresh) === JSON.stringify(now) ? now : fresh; });
      }, () => { /* the server checks again at checkout */ });
    };
    const timer = window.setInterval(again, 60_000);
    document.addEventListener('visibilitychange', again);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', again); };
  }, []);
  // Coupons from the API: the cart's list, plus hidden codes the shopper typed. The server checks the code again at checkout.
  const [listed, setListed] = useState<Coupon[]>([]);
  const [typed, setTyped] = useState<Coupon[]>([]);
  const typedRef = useRef(typed);
  typedRef.current = typed;
  const known = useMemo(() => [...listed, ...typed.filter((t) => !listed.some((l) => l.code === t.code))], [listed, typed]);
  const coupon = known.find((c) => c.code === code);
  // A saved hidden code isn't in the public list: ask for it by name. Gone: take it off.
  const knownRef = useRef(known);
  knownRef.current = known;
  useEffect(() => {
    if (!code || knownRef.current.some((c) => c.code === code)) return;
    let live = true;
    getCoupon(code).then(
      (c) => { if (live) setTyped((prev) => [c, ...prev.filter((x) => x.code !== c.code)]); },
      (error: unknown) => { if (live && error instanceof ApiError && error.status === 404) setCoupon(null); },
    );
    return () => { live = false; };
  }, [code, setCoupon]);
  // The logged-in shopper's coupon uses (GET /me/coupons). undefined for a guest.
  const [shopper, setShopper] = useState<string>();
  const [mine, setMine] = useState<MyCoupons>();
  const newShopper = mine?.newShopper;

  /** Fresh coupons (used counts change with every order), the typed hidden ones too. */
  const refreshCoupons = useCallback(() => {
    getCoupons().then(setListed, () => { /* keep the last list; checkout checks again */ });
    const hidden = typedRef.current;
    if (hidden.length) {
      Promise.allSettled(hidden.map((c) => getCoupon(c.code))).then((all) => {
        setTyped(all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
      });
    }
  }, []);
  useEffect(() => {
    refreshCoupons();
    const again = () => { if (document.visibilityState === 'visible') refreshCoupons(); };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [refreshCoupons]);
  // A new login, or a new order or cancel: this shopper's uses and everyone's counts change
  useEffect(() => {
    if (!shopper) { setMine(undefined); return; }
    let live = true;
    getMyCoupons().then((m) => { if (live) setMine(m); }, () => { /* the cart still works; checkout checks again */ });
    refreshCoupons();
    return () => { live = false; };
  }, [shopper, refreshCoupons]);
  const [cartOpen, setCartOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);

  // Products the server said just sold out
  const [gone, setGone] = useState<string[]>([]);

  const inStore = useCallback(
    (product: Product): Product => {
      if (!store.id || store.unavailable.includes(product.id) || gone.includes(product.id)) return { ...product, packs: product.packs.map((p) => ({ ...p, stock: 0 })) };
      // A pack the store has no row for counts as sold out.
      return stock ? { ...product, packs: product.packs.map((p) => ({ ...p, stock: stock.get(`${product.id}/${p.id}`) ?? 0 })) } : product;
    },
    [store, gone, stock],
  );

  const lines = useMemo<CartLine[]>(
    () =>
      entries.flatMap(({ productId, packId, quantity }) => {
        const found = findProduct(productId);
        const product = found && inStore(found);
        const pack = product?.packs.find((p) => p.id === packId);
        return product && pack ? [{ product, pack, quantity }] : [];
      }),
    [entries, inStore],
  );

  // Sold out at this store, or a different price than when it went into the cart
  const cartChanges = useMemo<CartChange[]>(() => lines.flatMap(({ product, pack }) => {
    const was = entries.find((e) => e.productId === product.id && e.packId === pack.id)?.price ?? pack.price;
    if (pack.stock > 0 && was === pack.price) return [];
    return [{ productId: product.id, packId: pack.id, name: product.name, was, price: pack.stock > 0 ? pack.price : undefined }];
  }), [lines, entries]);

  const setQuantity = useCallback((product: Product, pack: Pack, quantity: number) => {
    setEntries((prev) => {
      const same = (e: Entry) => e.productId === product.id && e.packId === pack.id;
      if (quantity <= 0) return prev.filter((e) => !same(e));
      if (prev.some(same)) return prev.map((e) => (same(e) ? { ...e, quantity } : e));
      return [...prev, { productId: product.id, packId: pack.id, quantity, price: pack.price }];
    });
  }, [setEntries]);

  const changeLocation = useCallback((next: DeliveryLocation, nextStore: StoreBranch) => {
    setLocation(next);
    setStore(nextStore);
    setPlaceChosen(true);
    const area = places.find((p) => p.pincode === next.pincode);
    saveArea(area ?? { label: next.details?.area ?? next.pincode, line: `Pincode ${next.pincode}`, pincode: next.pincode });
    setEntries((prev) => prev.filter((e) => !nextStore.unavailable.includes(e.productId)));
  }, [setEntries]);

  const problemOf = useCallback((c: Coupon | undefined) => couponProblem(c, {
    items: lines.map((l) => ({ categoryId: l.product.categoryId, amount: l.pack.price * l.quantity })),
    storeId: store.id, deliveryFee: computeBill(lines, billRules).delivery, now: Date.now(), newShopper,
    usedByShopper: c && mine?.uses[c.code],
    storeName: (id) => stores.find((s) => s.id === id)?.name.replace('ZapKart ', '') ?? id,
    categoryName: (id) => findCategory(id)?.name ?? id,
  }), [lines, store, newShopper, mine]);
  const checkCoupon = useCallback((wanted: string) => problemOf(known.find((c) => c.code === wanted)), [problemOf, known]);
  // A typed code the list doesn't have may be a hidden one: ask the server
  const lookupCoupon = useCallback(async (wanted: string) => {
    const found = known.find((c) => c.code === wanted);
    if (found) return problemOf(found);
    try {
      const c = await getCoupon(wanted);
      setTyped((prev) => [c, ...prev.filter((x) => x.code !== c.code)]);
      return problemOf(c);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return problemOf(undefined);
      return error instanceof Error ? error.message : 'Try again in a moment.';
    }
  }, [known, problemOf]);
  // Checked again after every change, so a coupon that stops working takes nothing off and says why
  const problem = coupon && checkCoupon(coupon.code);

  const state = useMemo<ShopState>(
    () => ({
      location,
      placeChosen,
      store,
      lines,
      bill: computeBill(lines, billRules, problem ? undefined : coupon),
      coupon,
      couponProblem: problem,
      setCoupon,
      coupons: shownCoupons(listed, { now: Date.now(), storeId: store.id, newShopper }),
      checkCoupon,
      lookupCoupon,
      refreshCoupons,
      setShopper,
      linkCart,
      unlinkCart,
      cartOpen,
      locationOpen,
      openCart: () => setCartOpen(true),
      closeCart: () => setCartOpen(false),
      openLocation: () => setLocationOpen(true),
      closeLocation: () => setLocationOpen(false),
      inStore,
      quantityOf: (productId, packId) => entries.find((e) => e.productId === productId && e.packId === packId)?.quantity ?? 0,
      limitOf: (pack) => Math.min(pack.stock, maxPerItem),
      setQuantity,
      cartChanges,
      acceptChanges: () => {
        setEntries((prev) => prev.flatMap((e): Entry[] => {
          const change = cartChanges.find((c) => c.productId === e.productId && c.packId === e.packId);
          if (!change) return [e];
          return change.price === undefined ? [] : [{ ...e, price: change.price }];
        }));
      },
      takeOrdered: (ordered) => {
        setEntries((prev) => prev.flatMap((e) => {
          const left = e.quantity - (ordered.find((o) => o.productId === e.productId && o.packId === e.packId)?.quantity ?? 0);
          return left > 0 ? [{ ...e, quantity: left }] : [];
        }));
        setCoupon(null);
      },
      sellOut: (productId) => {
        setGone((prev) => [...prev, productId]);
        setEntries((prev) => prev.filter((e) => e.productId !== productId));
      },
      missingAt: (other) => lines.map((l) => l.product).filter((p, i, all) => other.unavailable.includes(p.id) && all.indexOf(p) === i),
      changeLocation,
    }),
    [location, placeChosen, store, lines, cartChanges, coupon, problem, listed, newShopper, checkCoupon, lookupCoupon, refreshCoupons, entries, cartOpen, locationOpen, inStore, setQuantity, changeLocation, setEntries, setCoupon, linkCart, unlinkCart],
  );

  return <ShopContext.Provider value={state}>{children}</ShopContext.Provider>;
}
