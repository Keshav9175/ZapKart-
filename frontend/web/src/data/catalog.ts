import { Apple, Candy, Coffee, Croissant, Milk, Package, Popcorn, SoapDispenserDroplet, Soup, SprayCan, Wheat } from 'lucide-react';
import { getCatalog, getShopRules, type ApiCategory, type ApiProduct } from '@/api/catalog';
import type { IconType } from '@/zapkart/core/types';
import type { BillRules, Category, Product } from '@/zapkart/store/types';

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

/** Stock is per store and comes with the stores. Until then every pack counts as in stock. */
const IN_STOCK_FOR_NOW = 99;

/** "1 kg" → "1-kg". The design's sample orders name packs this way. Orders will switch to the database id. */
const packKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/* API shape → the shape the design's components already use. */

const toCategory = (c: ApiCategory): Category => ({
  id: c.id,
  name: c.name,
  shortName: c.shortName ?? c.name,
  image: c.image ?? '',
  icon: (c.icon && icons[c.icon]) || Package,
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
    stock: IN_STOCK_FOR_NOW,
  })),
  // The product page loads these itself (from MongoDB), only when it opens.
  description: '',
  highlights: [],
  facts: [],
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
};

export async function loadCatalog() {
  // Both at the same time: products, and the fees and rules the admin set in Settings
  const [data, rules] = await Promise.all([getCatalog(), getShopRules()]);
  catalog.categories = data.categories.map(toCategory);
  catalog.products = data.products.map(toProduct);
  catalog.rules = {
    billRules: { freeDeliveryFrom: rules.freeDeliveryFrom / 100, deliveryFee: rules.deliveryFee / 100, handlingFee: rules.handlingFee / 100 },
    minOrder: rules.minimumOrder / 100,
    maxPerItem: rules.maxPerItem,
  };
  catalog.loaded = true;
}
