import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getStoreStock } from '@/api/catalog';
import { catalog } from '@/data/catalog';
import { coupons, couponsOn, TODAY } from '@/data/offers';
import { billRules, findCategory, findProduct, maxPerItem, noStore, places, storeFor, stores } from '@/data/shop';
import { computeBill } from '@/zapkart/store/format';
import { couponProblem, shownCoupons } from '@/zapkart/store/offers';
import type { CartLine, DeliveryLocation, Pack, Product, StoreBranch } from '@/zapkart/store/types';
import { loadAccount } from './account-storage';
import { ShopContext, type CartChange, type ShopState } from './shop-context';

/** Two sample problems. Each happens once, the first time its product goes to checkout. */
const LATE: Record<string, { price?: number }> = { lemon: {}, peanuts: { price: 49 } };

interface Entry {
  productId: string;
  packId: string;
  quantity: number;
}

/** The saved address that was chosen before the refresh. */
function startPlace(): DeliveryLocation {
  const account = loadAccount();
  const place = account?.addresses.find((a) => a.id === account.deliverTo);
  return place && storeFor(place.pincode) ? place : places[0];
}

/** Cart and delivery location for the whole prototype. The cart is kept in memory: a refresh empties it. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [location, setLocation] = useState<DeliveryLocation>(startPlace);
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
  const [code, setCoupon] = useState<string | null>(null);
  const coupon = couponsOn ? coupons.find((c) => c.code === code) : undefined;
  const [newShopper, setNewShopper] = useState<boolean>();
  const [cartOpen, setCartOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);

  // Products from LATE that already changed
  const [changed, setChanged] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);

  const inStore = useCallback(
    (product: Product): Product => {
      const late = changed.includes(product.id) ? LATE[product.id] : undefined;
      if (!store.id || store.unavailable.includes(product.id) || gone.includes(product.id) || (late && late.price === undefined)) return { ...product, packs: product.packs.map((p) => ({ ...p, stock: 0 })) };
      // A pack the store has no row for counts as sold out.
      const counted = stock ? { ...product, packs: product.packs.map((p) => ({ ...p, stock: stock.get(`${product.id}/${p.id}`) ?? 0 })) } : product;
      return late ? { ...counted, packs: counted.packs.map((p) => ({ ...p, price: late.price! })) } : counted;
    },
    [store, changed, gone, stock],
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

  const cartChanges = useMemo<CartChange[]>(() => lines.filter((l) => l.product.id in LATE && !changed.includes(l.product.id)).map(({ product, pack }) => ({ productId: product.id, name: product.name, was: pack.price, price: LATE[product.id].price })), [lines, changed]);

  const setQuantity = useCallback((product: Product, pack: Pack, quantity: number) => {
    setEntries((prev) => {
      const same = (e: Entry) => e.productId === product.id && e.packId === pack.id;
      if (quantity <= 0) return prev.filter((e) => !same(e));
      if (prev.some(same)) return prev.map((e) => (same(e) ? { ...e, quantity } : e));
      return [...prev, { productId: product.id, packId: pack.id, quantity }];
    });
  }, []);

  const changeLocation = useCallback((next: DeliveryLocation, nextStore: StoreBranch) => {
    setLocation(next);
    setStore(nextStore);
    setEntries((prev) => prev.filter((e) => !nextStore.unavailable.includes(e.productId)));
  }, []);

  const checkCoupon = useCallback((wanted: string) => couponProblem(coupons.find((c) => c.code === wanted), {
    items: lines.map((l) => ({ categoryId: l.product.categoryId, amount: l.pack.price * l.quantity })),
    storeId: store.id, deliveryFee: computeBill(lines, billRules).delivery, now: TODAY, newShopper,
    storeName: (id) => stores.find((s) => s.id === id)?.name.replace('ZapKart ', '') ?? id,
    categoryName: (id) => findCategory(id)?.name ?? id,
  }), [lines, store, newShopper]);
  // Checked again after every change, so a coupon that stops working takes nothing off and says why
  const problem = coupon && checkCoupon(coupon.code);

  const state = useMemo<ShopState>(
    () => ({
      location,
      store,
      lines,
      bill: computeBill(lines, billRules, problem ? undefined : coupon),
      coupon,
      couponProblem: problem,
      setCoupon,
      coupons: shownCoupons(coupons, { now: TODAY, storeId: store.id, newShopper }),
      checkCoupon,
      setNewShopper,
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
        setChanged((prev) => [...prev, ...cartChanges.map((c) => c.productId)]);
        setEntries((prev) => prev.filter((e) => !cartChanges.some((c) => c.productId === e.productId && c.price === undefined)));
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
    [location, store, lines, cartChanges, coupon, problem, newShopper, checkCoupon, entries, cartOpen, locationOpen, inStore, setQuantity, changeLocation],
  );

  return <ShopContext.Provider value={state}>{children}</ShopContext.Provider>;
}
