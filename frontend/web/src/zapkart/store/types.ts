import type { IconType } from '../core/types';

/** Soft background colours for photos, tiles and banners. Maps to --tint-* tokens. */
export type Tint = 'mint' | 'butter' | 'peach' | 'sky' | 'lilac' | 'rose' | 'oat';

/** Indian food labels: a green dot for veg, a brown triangle for non-veg (eggs included). */
export type Diet = 'veg' | 'non-veg';

export interface Pack {
  id: string;
  /** What the customer reads: "500 ml", "Pack of 4". */
  label: string;
  /** Amount in `unit`, used for the price per 100 g, 100 ml or piece. */
  quantity: number;
  unit: 'g' | 'ml' | 'pc';
  price: number;
  /** Printed maximum retail price. Equal to `price` when there is no discount. */
  mrp: number;
  /** Units left in the store. 0 means sold out. */
  stock: number;
}

export interface Fact {
  term: string;
  detail: string;
}

export interface Product {
  id: string;
  name: string;
  brand?: string;
  categoryId: string;
  subcategory: string;
  /** Photo path. Without one, ProductImage shows the category icon on a tint. */
  image?: string;
  diet?: Diet;
  packs: Pack[];
  rating: number;
  ratingCount: number;
  description: string;
  highlights: string[];
  facts: Fact[];
  /** Extra words that should find this product in search. */
  keywords?: string[];
}

export interface Category {
  id: string;
  name: string;
  /** Short label for the navigation bar. */
  shortName: string;
  image: string;
  icon: IconType;
  tint: Tint;
  subcategories: string[];
}

export interface Review {
  id: string;
  productId: string;
  name: string;
  rating: number;
  date: string;
  title: string;
  text: string;
}

export interface StoreBranch {
  id: string;
  name: string;
  pincodes: string[];
  etaMinutes: number;
  open: boolean;
  /** Not open because the team, or too many waiting orders, stopped it for now. */
  paused?: boolean;
  /** Shown when the store is closed: "7 am". */
  opensAt: string;
  /** Products this store does not carry. */
  unavailable: string[];
}

/** A point on the map. */
export interface MapPoint {
  lat: number;
  lng: number;
}

export interface DeliveryLocation {
  id: string;
  label: string;
  line: string;
  pincode: string;
  /** Who takes the order at the door. */
  receiver?: string;
  phone?: string;
  /** What was typed for a saved address, so it can be edited. */
  details?: AddressDetails;
  /** Where the map opens for this place. Never saved. */
  at?: MapPoint;
}

export interface AddressDetails {
  kind: 'Home' | 'Work' | 'Other';
  house: string;
  floor: string;
  building: string;
  landmark: string;
  street: string;
  /** Locality, without the rest of the address: "Indiranagar". */
  area?: string;
}

export interface CartLine {
  product: Product;
  pack: Pack;
  quantity: number;
}

export interface Bill {
  /** Number of units in the cart. */
  count: number;
  mrpTotal: number;
  itemTotal: number;
  savings: number;
  delivery: number;
  handling: number;
  /** What the coupon takes off. 0 without one, or while the order is too small for it. */
  couponOff: number;
  total: number;
  /** Amount still needed for free delivery. 0 once reached. */
  toFreeDelivery: number;
}

export interface Coupon {
  /** Capital letters and numbers. */
  code: string;
  /** Rupees off, a share of the items with a limit, or free delivery. */
  off: number | { percent: number; upTo: number } | 'delivery';
  /** Item total it starts working from. */
  minOrder: number;
  startsAt: number;
  endsAt: number;
  /** Most orders that can use it, and how many did. */
  totalUses?: number;
  used?: number;
  perShopper?: number;
  newOnly?: boolean;
  /** Empty means every store, or every product. */
  storeIds?: string[];
  categoryIds?: string[];
  /** Not in the cart list. It works when the code is typed. */
  hidden?: boolean;
  paused?: boolean;
}

export interface BillRules {
  freeDeliveryFrom: number;
  deliveryFee: number;
  handlingFee: number;
}
