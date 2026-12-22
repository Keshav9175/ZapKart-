import type { ApiCart } from '@/api/cart';
import { packIdOf } from '@/api/account';
import { catalog } from '@/data/catalog';
import { findProduct } from '@/data/shop';

/** One size in the cart. */
export interface Entry {
  productId: string;
  packId: string;
  quantity: number;
  /** The price the shopper saw when they put it in. If it is different later, the cart says so before checkout. */
  price: number;
}

/** The cart as this browser remembers it: all there is for a guest, a copy for the first paint after log in. */
export interface SavedCart {
  /** Whose cart it is. null: a guest's. */
  owner: number | null;
  entries: Entry[];
  coupon: string | null;
  /** The cart the server has, as text (cartText). Different from the cart itself: a change still has to be sent. */
  sent?: string;
}

const KEY = 'zapkart-cart';
const empty: SavedCart = { owner: null, entries: [], coupon: null };

const isEntry = (e: Partial<Entry> | null): e is Entry =>
  typeof e?.productId === 'string' && typeof e.packId === 'string' && Number.isInteger(e.quantity) && e.quantity! > 0 && typeof e.price === 'number'
  && Boolean(findProduct(e.productId)?.packs.some((p) => p.id === e.packId)); // no longer sold: leave it out

export function parseCart(text: string | null): SavedCart {
  try {
    const saved = JSON.parse(text ?? 'null') as Partial<SavedCart> | null;
    if (!saved || !Array.isArray(saved.entries)) return empty;
    return {
      owner: typeof saved.owner === 'number' ? saved.owner : null,
      entries: saved.entries.filter(isEntry),
      coupon: typeof saved.coupon === 'string' ? saved.coupon : null,
      sent: typeof saved.sent === 'string' ? saved.sent : undefined,
    };
  } catch {
    return empty;
  }
}
export function loadCart(): SavedCart {
  try { return parseCart(localStorage.getItem(KEY)); } catch { return empty; }
}
export function saveCart(cart: SavedCart) {
  try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch { /* A private window may not allow it. The cart works until a refresh. */ }
}
/** Another tab of this browser changed the cart. */
export function onCartSaved(listener: (cart: SavedCart) => void) {
  const heard = (e: StorageEvent) => { if (e.key === KEY) listener(parseCart(e.newValue)); };
  window.addEventListener('storage', heard);
  return () => window.removeEventListener('storage', heard);
}

/** This cart in the API's shape. */
export const toApiCart = (entries: Entry[], coupon: string | null): ApiCart => ({
  lines: entries.flatMap((e) => { const packId = packIdOf(e.productId, e.packId); return packId ? [{ packId, quantity: e.quantity }] : []; }),
  couponCode: coupon,
});

/** The API's cart in this website's shape. Prices already seen in this browser are kept, so changes still show. */
export const fromApiCart = (cart: ApiCart, seen: Entry[]): Entry[] => cart.lines.flatMap(({ packId: id, quantity }) => {
  const [productId, packId] = catalog.packs.get(id)?.split('/') ?? [];
  const pack = productId ? findProduct(productId)?.packs.find((p) => p.id === packId) : undefined;
  if (!pack) return [];
  const before = seen.find((e) => e.productId === productId && e.packId === packId);
  return [{ productId, packId, quantity, price: before?.price ?? pack.price }];
});

/** Two carts are the same when their texts are. */
export const cartText = (entries: Entry[], coupon: string | null) => {
  const { lines } = toApiCart(entries, coupon);
  return JSON.stringify([lines.map((l) => [l.packId, l.quantity]).sort((a, b) => a[0] - b[0]), coupon]);
};
