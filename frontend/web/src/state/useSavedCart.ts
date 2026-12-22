import { useCallback, useEffect, useRef, useState } from 'react';
import { getCart, mergeCart, putCart, type ApiCart } from '@/api/cart';
import { cartText, fromApiCart, loadCart, onCartSaved, saveCart, toApiCart, type Entry } from './cart-storage';

/** Quick taps on + are sent together. */
const SEND_AFTER_MS = 500;

/**
 * The cart's lines and coupon, kept safe:
 * - guest: in this browser, so a refresh keeps it.
 * - logged in: also in the shopper's account, so it follows them to other devices.
 */
export function useSavedCart() {
  const [first] = useState(loadCart);
  const [entries, setEntries] = useState<Entry[]>(first.entries);
  const [coupon, setCoupon] = useState<string | null>(first.coupon);
  /** The shopper whose saved cart is open right now. undefined: a guest, or the server didn't answer yet. */
  const [linked, setLinked] = useState<number>();
  const owner = useRef(first.owner);
  /** What the server has. */
  const sent = useRef(first.sent);
  /** The shopper whose cart should be open. Tried again later when the server can't be reached. */
  const wanted = useRef<number>(undefined);
  const text = cartText(entries, coupon);
  // The cart right now, read after an answer arrives (the render that asked may be old by then)
  const now = useRef({ entries, coupon, text });
  now.current = { entries, coupon, text };

  const remember = useCallback(() => {
    saveCart({ owner: owner.current, entries: now.current.entries, coupon: now.current.coupon, sent: sent.current });
  }, []);

  const adopt = useCallback((cart: ApiCart) => {
    const next = fromApiCart(cart, now.current.entries);
    sent.current = cartText(next, cart.couponCode);
    setEntries(next);
    setCoupon(cart.couponCode);
  }, []);

  const send = useCallback(async () => {
    const { entries: e, coupon: c, text: sending } = now.current;
    await putCart(toApiCart(e, c));
    sent.current = sending;
    remember();
  }, [remember]);

  /** Opens the shopper's saved cart and joins it with what this browser has. */
  const link = useCallback(async (customerId: number) => {
    wanted.current = customerId;
    const start = now.current;
    const mine = owner.current === customerId;
    const guest = owner.current === null && start.entries.length > 0;
    try {
      // A change of theirs that wasn't sent yet wins. A guest's cart is added. Anything else: the saved cart.
      let cart = mine && start.text !== sent.current ? await putCart(toApiCart(start.entries, start.coupon))
        : guest ? await mergeCart(toApiCart(start.entries, start.coupon))
        : await getCart();
      if (wanted.current !== customerId) return; // logged out meanwhile
      // They added something while we were asking: keep that too
      if (now.current.text !== start.text) cart = await mergeCart(toApiCart(now.current.entries, now.current.coupon));
      if (wanted.current !== customerId) return;
      owner.current = customerId;
      adopt(cart);
      setLinked(customerId);
    } catch { /* Can't be reached: the browser's copy works, and we try again when they come back to the tab. */ }
  }, [adopt]);

  /** Logged out: the cart is safe in the account, so this browser forgets it. A guest's cart stays. */
  const unlink = useCallback(async () => {
    wanted.current = undefined;
    const last = linked !== undefined && now.current.text !== sent.current ? putCart(toApiCart(now.current.entries, now.current.coupon)) : undefined;
    setLinked(undefined);
    if (owner.current !== null) {
      owner.current = null;
      sent.current = undefined;
      setEntries([]);
      setCoupon(null);
      saveCart({ owner: null, entries: [], coupon: null });
    }
    await last?.catch(() => { /* Already logged out, or offline. */ });
  }, [linked]);

  // Every change: remember it here at once, and send it to the account a moment later
  useEffect(() => {
    remember();
    if (linked === undefined || text === sent.current) return;
    const timer = window.setTimeout(() => { void send().catch(() => { /* Sent again with the next change, or when they come back. */ }); }, SEND_AFTER_MS);
    return () => window.clearTimeout(timer);
    // entries: an accepted price changes them but not the text
  }, [text, entries, linked, remember, send]);

  // Back on this tab: the cart may have changed on another device
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      if (linked === undefined) { if (wanted.current !== undefined) void link(wanted.current); return; }
      const before = now.current.text;
      if (before !== sent.current) { void send().catch(() => undefined); return; }
      getCart().then((cart) => { if (wanted.current === linked && now.current.text === before) adopt(cart); }, () => undefined);
    };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [linked, link, send, adopt]);

  // The same cart in two tabs of this browser
  useEffect(() => onCartSaved((cart) => {
    if (cart.owner !== owner.current) return;
    sent.current = cart.sent;
    if (cartText(cart.entries, cart.coupon) === now.current.text) return;
    setEntries(cart.entries);
    setCoupon(cart.coupon);
  }), []);

  return { entries, setEntries, coupon, setCoupon, linkCart: link, unlinkCart: unlink };
}
