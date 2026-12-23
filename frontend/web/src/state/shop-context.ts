import { createContext, useContext } from 'react';
import type { Bill, CartLine, Coupon, DeliveryLocation, Pack, Product, StoreBranch } from '@/zapkart/store/types';

/** Something that is different from when it was put in the cart. No price means sold out. */
export interface CartChange { productId: string; packId: string; name: string; was: number; price?: number }

export interface ShopState {
  location: DeliveryLocation;
  /** false while we only guessed the area: a new visitor who has not picked one. */
  placeChosen: boolean;
  store: StoreBranch;
  lines: CartLine[];
  bill: Bill;
  /** The chosen coupon. It takes nothing off while there is a problem with it. */
  coupon?: Coupon;
  couponProblem?: string;
  /** null takes the coupon off. */
  setCoupon: (code: string | null) => void;
  /** Coupons for the list in the cart. */
  coupons: Coupon[];
  /** Why a code can't be used, or nothing when it works. */
  checkCoupon: (code: string) => string | undefined;
  /** The same for a typed code, asking the server about codes the list doesn't have (hidden ones). */
  lookupCoupon: (code: string) => Promise<string | undefined>;
  /** Loads the coupons again, after the server said one doesn't work any more. */
  refreshCoupons: () => void;
  /**
   * Who is logged in and what they ordered, as one text (undefined for a guest). When it changes, the
   * shopper's coupon uses load again from the server: they decide "new shoppers only" and "once per shopper".
   */
  setShopper: (key: string | undefined) => void;
  /** Logged in: opens the shopper's saved cart and adds what a guest had put in. */
  linkCart: (customerId: number) => Promise<void>;
  /** Logged out: sends the last change, then forgets the cart in this browser. */
  unlinkCart: () => Promise<void>;
  cartOpen: boolean;
  locationOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  openLocation: () => void;
  closeLocation: () => void;
  /** The same product, marked sold out when the current store does not carry it. */
  inStore: (product: Product) => Product;
  quantityOf: (productId: string, packId: string) => number;
  /** Most units of this pack that can be in the cart. */
  limitOf: (pack: Pack) => number;
  /** 0 removes the line. */
  setQuantity: (product: Product, pack: Pack, quantity: number) => void;
  /** What changed in the cart since it was filled. Asked when the shopper goes to checkout. */
  cartChanges: CartChange[];
  acceptChanges: () => void;
  /** After an order is placed: takes out what was ordered, and the coupon. Anything added since stays. */
  takeOrdered: (lines: { productId: string; packId: string; quantity: number }[]) => void;
  /** The store ran out: takes it out of the cart and shows it as sold out. */
  sellOut: (productId: string) => void;
  /** Cart products that a different store does not carry. */
  missingAt: (store: StoreBranch) => Product[];
  /** Switches store and drops the cart lines it cannot deliver. */
  changeLocation: (location: DeliveryLocation, store: StoreBranch) => void;
}

export const ShopContext = createContext<ShopState | null>(null);

export function useShop(): ShopState {
  const state = useContext(ShopContext);
  if (!state) throw new Error('useShop must be used inside <ShopProvider>');
  return state;
}
