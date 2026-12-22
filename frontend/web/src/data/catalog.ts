import { Apple, Candy, Coffee, Croissant, Milk, Package, Popcorn, SoapDispenserDroplet, Soup, SprayCan, Wheat } from 'lucide-react';
import { getCatalog, getShopRules, getStores, type ApiCategory, type ApiProduct, type ApiStore } from '@/api/catalog';
import type { IconType } from '@/zapkart/core/types';
import type { BillRules, Category, Product, StoreBranch } from '@/zapkart/store/types';

/** The database keeps an icon's name ("milk"). These are the icons it can name. Unknown names get a box. */
const icons: Record<string, IconType> = {
  apple: Apple,
  milk: Milk,
  croissant: Croissant,
  wheat: Wheat,
  popcorn: Popcorn,
  coffee: Coffee,
  soup: Soup,
  candy: Candy,
  'spray-can': SprayCan,
  'soap-dispenser-droplet': SoapDispenserDroplet,
};

/** The icon for a name the database keeps ("milk"). Unknown or empty names get a box. */
export const iconFor = (name: string | null | undefined): IconType => (name && icons[name]) || Package;

/** Stock is per store: ShopProvider loads the chosen store's numbers. Until they arrive, a pack counts as in stock. */
const UNTIL_STOCK_LOADS = 99;

/** "1 kg" → "1-kg": how the website names a size. api/account.ts turns it into the database id for orders. */
export const packKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/* API shape → the shape the design's components already use. */

const toCategory = (c: ApiCategory): Category => ({
  id: c.id,
  name: c.name,
  shortName: c.shortName ?? c.name,
  image: c.image ?? '',
  icon: iconFor(c.icon),
  tint: c.tint ?? 'oat',
  subcategories: c.subcategories,
});

const toProduct = (p: ApiProduct): Product => ({
  id: p.id,
  name: p.name,
  brand: p.brand ?? undefined,
  categoryId: p.categoryId,
  subcategory: p.subcategory ?? '',
  image: p.image ?? undefined,
  diet: p.diet ?? undefined,
  keywords: p.keywords,
  rating: p.rating,
  ratingCount: p.ratingCount,
  packs: p.packs.map((k) => ({
    id: packKey(k.label),
    label: k.label,
    quantity: k.quantity,
    unit: k.unit,
    price: k.price / 100, // paise → rupees, because the website shows rupees everywhere
    mrp: k.mrp / 100,
    stock: UNTIL_STOCK_LOADS,
  })),
  // The product page loads these itself (from MongoDB), only when it opens.
  description: '',
  highlights: [],
  facts: [],
});

/** "06:00" → "6 am", "18:30" → "6:30 pm": how the website shows when a closed store opens. */
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const hour = h % 12 || 12;
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
};

const toStore = (s: ApiStore): StoreBranch => ({
  id: s.id, name: s.name, pincodes: s.pincodes, etaMinutes: s.etaMinutes, open: s.open, paused: s.paused, opensAt: clock(s.opensAt), unavailable: s.unavailable,
});

/** Fees and order rules, in rupees like the rest of the website. */
export interface ShopRules {
  billRules: BillRules;
  minOrder: number;
  maxPerItem: number;
}

/** Filled once by loadCatalog(), before the website starts. data/shop.ts reads it. */
export const catalog = {
  loaded: false,
  categories: [] as Category[],
  products: [] as Product[],
  rules: { billRules: { freeDeliveryFrom: 0, deliveryFee: 0, handlingFee: 0 }, minOrder: 0, maxPerItem: 1 } as ShopRules,
  stores: [] as StoreBranch[],
  /** Database pack id → "productSlug/packKey", the way the website names a pack. Turns stock rows into packs. */
  packs: new Map<number, string>(),
};

/** Asks again which stores take orders. The list stays the same array, so every reader sees the change. */
export async function refreshStores(): Promise<StoreBranch[]> {
  const fresh = (await getStores()).map(toStore);
  catalog.stores.splice(0, catalog.stores.length, ...fresh);
  return catalog.stores;
}

export async function loadCatalog() {
  // All at the same time: products, the fees and rules the admin set in Settings, and the stores
  const [data, rules, stores] = await Promise.all([getCatalog(), getShopRules(), getStores()]);
  catalog.categories = data.categories.map(toCategory);
  catalog.products = data.products.map(toProduct);
  catalog.packs = new Map(data.products.flatMap((p) => p.packs.map((k) => [k.id, `${p.id}/${packKey(k.label)}`] as const)));
  catalog.stores = stores.map(toStore);
  catalog.rules = {
    billRules: { freeDeliveryFrom: rules.freeDeliveryFrom / 100, deliveryFee: rules.deliveryFee / 100, handlingFee: rules.handlingFee / 100 },
    minOrder: rules.minimumOrder / 100,
    maxPerItem: rules.maxPerItem,
  };
  catalog.loaded = true;
}
