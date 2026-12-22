import type { Diet, Fact, Tint } from '@/zapkart/store/types';
import { api } from './client';

/* What the API sends. Prices are in paise (₹1 = 100 paise), like in the database. */

export interface ApiCategory {
  id: string;
  name: string;
  shortName: string | null;
  image: string | null;
  icon: string | null;
  tint: Tint | null;
  subcategories: string[];
}

export interface ApiPack {
  id: number;
  label: string;
  quantity: number;
  unit: 'g' | 'ml' | 'pc';
  price: number;
  mrp: number;
}

export interface ApiProduct {
  id: string;
  name: string;
  brand: string | null;
  categoryId: string;
  subcategory: string | null;
  image: string | null;
  diet: Diet | null;
  keywords: string[];
  rating: number;
  ratingCount: number;
  packs: ApiPack[];
}

export interface ProductContent {
  description: string;
  highlights: string[];
  facts: Fact[];
  images: string[];
}

/** All categories and live products. Called once, when the website starts. */
export const getCatalog = () => api<{ categories: ApiCategory[]; products: ApiProduct[] }>('/catalog');

/** "About this product" text, loaded when a product page opens. */
export const getProductContent = (slug: string) => api<ProductContent>(`/products/${encodeURIComponent(slug)}/content`);

/** Fees and order rules from GET /settings (set by the admin). Money in paise. */
export interface ApiShopRules {
  freeDeliveryFrom: number;
  deliveryFee: number;
  handlingFee: number;
  minimumOrder: number;
  maxPerItem: number;
  deliverWithin: number | null;
  cashOnDelivery: boolean;
}

export const getShopRules = () => api<ApiShopRules>('/settings');

/** A store as GET /stores sends it. `open` = taking orders right now. Times are "06:00" (India time). */
export interface ApiStore {
  id: string;
  name: string;
  pincodes: string[];
  etaMinutes: number;
  open: boolean;
  /** Stopped for now by the team or by too many waiting orders. */
  paused: boolean;
  opensAt: string;
  closesAt: string;
  unavailable: string[];
}

/** Every store shoppers can see (stores being set up or archived are left out). */
export const getStores = () => api<ApiStore[]>('/stores');

/** How many of each pack one store has. `packId` is the database id of the pack; 0 = sold out. */
export const getStoreStock = (slug: string) => api<{ store: string; items: { packId: number; stock: number }[] }>(`/stores/${encodeURIComponent(slug)}/stock`);
