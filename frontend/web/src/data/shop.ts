/**
 * All sample content for the ZapKart design prototype: categories, products, offers, reviews,
 * stores and addresses. Brands, people and prices are made up. Photos are AI-generated stand-ins.
 */
import type { BillRules, Category, DeliveryLocation, Product, StoreBranch, Tint } from '@/zapkart/store/types';
import type { HeroSlide } from '@/zapkart/store/Promo';
import { discountPercent, isSoldOut, rupees } from '@/zapkart/store/format';
import { catalog } from './catalog';

/* -------------------------------------------------------------- Categories */

const photo = (name: string) => `images/products/${name}.webp`;
/** The same photo without the empty margin around it, for cards that place products freely. */
const cutout = (name: string) => `images/cutouts/${name}.webp`;

// Categories and products come from the API now (see data/catalog.ts and main.tsx).
if (!catalog.loaded) throw new Error('data/shop.ts was imported before the catalogue loaded. Import it only after loadCatalog().');

/* Shop rules: set by the admin in Settings, loaded with the catalogue (GET /settings). */
export const billRules: BillRules = catalog.rules.billRules;

/** Most units of one pack a customer can order at once. */
export const maxPerItem = catalog.rules.maxPerItem;

/** Smallest order in rupees, before delivery and handling. */
export const minOrder = catalog.rules.minOrder;

export const categories: Category[] = catalog.categories;
export const products: Product[] = catalog.products;

const byId = new Map(products.map((p) => [p.id, p]));
export const findProduct = (id: string) => byId.get(id);
export const findCategory = (id: string) => categories.find((c) => c.id === id);
export const productsIn = (categoryId: string) => products.filter((p) => p.categoryId === categoryId);
const pick = (...ids: string[]) => ids.map((id) => byId.get(id)).filter((p): p is Product => p !== undefined);

/** undefined for a category without products yet. */
export const lowestPrice = (categoryId: string) => { const prices = productsIn(categoryId).flatMap((p) => p.packs.map((k) => k.price)); return prices.length ? Math.min(...prices) : undefined; };
const topDiscount = (list: Product[]) => Math.max(0, ...list.flatMap((p) => p.packs.map((k) => discountPercent(k.price, k.mrp))));
/** The first pack of a product. undefined when the shop doesn't sell that product right now. */
const firstPack = (id: string) => pick(id)[0]?.packs[0];

/* --------------------------------------------------------------- Home page */

export const heroSlides = ({ etaMinutes, open, paused, opensAt }: Pick<StoreBranch, 'etaMinutes' | 'open' | 'paused' | 'opensAt'>): HeroSlide[] => [
  { id: 'groceries', title: open ? `Groceries at your door in ${etaMinutes} minutes` : paused ? 'Fill your cart now, order a little later' : `Fill your cart now, order from ${opensAt}`, text: 'Fruit, vegetables, milk and daily basics from the ZapKart store near you.', cta: 'Shop fresh produce', to: '/category/produce', tint: 'mint', image: 'images/banners/hero-grocery.webp' },
  { id: 'breakfast', title: 'Breakfast before your first meeting', text: 'Milk, eggs, bread and fruit. Order when you wake up and eat ten minutes later.', cta: 'Shop dairy and eggs', to: '/category/dairy', tint: 'butter', image: 'images/banners/hero-breakfast.webp' },
  { id: 'snacks', title: 'Match tonight? Snacks are covered', text: `Chips, bhujia and cold lime soda${firstPack('soda') ? `, starting at ${rupees(firstPack('soda')!.price)}` : ''}.`, cta: 'Shop snacks', to: '/category/snacks', tint: 'peach', cutouts: [photo('bhujia'), photo('chips'), photo('soda')] },
];

/** The most-rated product with a photo in every aisle, from what the current store has. */
export const bestSellers = (inStore: (p: Product) => Product) =>
  categories.flatMap((category) => {
    const [top] = products
      .filter((p) => p.categoryId === category.id && p.image)
      .map(inStore)
      .filter((p) => !isSoldOut(p))
      .sort((a, b) => b.ratingCount - a.ratingCount);
    return top ? [{ category, product: top }] : [];
  });

export interface OfferData {
  id: string;
  title: string;
  text: string;
  cta?: string;
  to: string;
  tint: Tint;
  images: string[];
  price?: { price: number; mrp: number };
  /** large 2×2 · wide 2×1 · small 1×1 on desktop. */
  size: 'large' | 'wide' | 'small';
}

/** An offer only shows while the shop sells every product in it, so it never links to a missing page. */
const offerOn = (ids: string[], make: (sold: Product[]) => OfferData): OfferData[] => {
  const sold = pick(...ids);
  return sold.length === ids.length ? [make(sold)] : [];
};

export const offers: OfferData[] = [
  ...offerOn(['tomato', 'onion', 'potato', 'coriander'], (sold) => ({ id: 'sabzi', title: topDiscount(sold) ? `Up to ${topDiscount(sold)}% off this week’s sabzi` : 'This week’s sabzi', text: 'Tomatoes, onions, potatoes and a bunch of dhaniya.', cta: 'Shop vegetables', to: '/category/produce', tint: 'mint', images: [cutout('coriander'), cutout('onion'), cutout('tomato'), cutout('potato')], size: 'large' })),
  ...offerOn(['tea', 'cookies'], (sold) => ({ id: 'chai', title: 'Chai and biscuits', text: `Assam tea and choco chip cookies${topDiscount(sold) ? `, up to ${topDiscount(sold)}% off` : ''}.`, cta: 'Shop tea', to: '/category/drinks', tint: 'lilac', images: [cutout('tea'), cutout('cookies')], size: 'wide' })),
  ...offerOn(['noodles'], () => ({ id: 'noodles', title: 'Masala noodles', text: 'Four packs inside', price: firstPack('noodles'), to: '/product/noodles', tint: 'butter', images: [cutout('noodles')], size: 'small' })),
  ...offerOn(['chocolate'], () => ({ id: 'chocolate', title: 'Dark chocolate 70%', text: '80 g bar', price: firstPack('chocolate'), to: '/product/chocolate', tint: 'rose', images: [cutout('chocolate')], size: 'small' })),
];

export interface ShelfData {
  id: string;
  title: string;
  text?: string;
  to: string;
  products: Product[];
}

/** The budget shelf on Home: where the slider starts, and how far it goes. */
export const budget = { start: 99, min: 19, max: 199, step: 10 };
const snackShelf = pick('chips', 'noodles', 'bhujia', 'soda', 'cookies', 'chocolate', 'makhana', 'peanuts');

export const shelves: ShelfData[] = [
  { id: 'essentials', title: 'Daily essentials', text: 'The things that run out first', to: '/category/dairy', products: pick('milk', 'bread', 'eggs', 'curd', 'atta', 'tea', 'paneer', 'butter', 'salt') },
  { id: 'fresh', title: 'Fresh today', text: 'Restocked every morning', to: '/category/produce', products: pick('tomato', 'banana', 'onion', 'potato', 'coriander', 'apple', 'lemon', 'spinach') },
  { id: 'snacks', title: 'Snacks and munchies', text: 'For chai breaks and late nights', to: '/category/snacks', products: snackShelf },
];

/** Products with a photo that can appear on the budget shelf. One chips flavour is enough there. */
export const budgetProducts = products.filter((p) => p.image && !isSoldOut(p) && !p.id.startsWith('chips-'));

export const testimonials = [
  { name: 'Ananya Rao', role: 'Orders most mornings', quote: 'Milk and bread reach me before the kids wake up. I stopped keeping a spare packet.' },
  { name: 'Farhan Sheikh', role: 'Cooks every evening', quote: 'The coriander is actually fresh. Once it wasn’t, and the refund came the same day.' },
  { name: 'Meera Krishnan', role: 'Orders for her parents too', quote: 'I checked the packet when it came. The app price was lower than the one printed on it.' },
  { name: 'Kabir Nair', role: 'Orders on weekends', quote: 'They sent the wrong biscuits once. I handed them back at the door and that was it.' },
];

/** Questions on Home. Answers use the same fees and times as the cart. */
export const faqs = ({ etaMinutes }: Pick<StoreBranch, 'etaMinutes'>) => [
  { id: 'time', question: 'How long does delivery take?', answer: `${etaMinutes ? `About ${etaMinutes} minutes to your address.` : 'It depends on your nearest store.'} The time at the top of the page is always the current one.` },
  { id: 'cost', question: 'What does delivery cost?', answer: `${rupees(billRules.deliveryFee)}, or nothing on orders of ${rupees(billRules.freeDeliveryFrom)} or more. Every order also has a ${rupees(billRules.handlingFee)} handling fee.` },
  { id: 'price', question: 'Are prices higher than in a shop?', answer: 'No. Every price is at or below the MRP printed on the packet.' },
  { id: 'return', question: 'What if something is wrong or not fresh?', answer: 'Hand it back to the rider at the door, or report it from your order later. We refund it.' },
  { id: 'area', question: 'Do you deliver to my area?', answer: 'Select your location at the top of the page and search for your area or pincode. We show your nearest store right away.' },
];

/* ----------------------------------------------------- Stores and addresses */

/** Stores from GET /stores (loaded with the catalogue). Set-up and archived stores aren't in the list. */
export const stores: StoreBranch[] = catalog.stores;

/** Used when no store is on sale yet (a fresh database): nothing can be bought, nothing breaks. */
export const noStore: StoreBranch = { id: '', name: 'ZapKart', pincodes: [], etaMinutes: 0, open: false, opensAt: '6 am', unavailable: [] };

export const storeFor = (pincode: string) => stores.find((s) => s.pincodes.includes(pincode));

/** Saved addresses of the sample shopper. Home is the same as in the admin dashboard. */
export const addresses: DeliveryLocation[] = [
  { id: 'home', label: 'Home', line: '18, 4th Cross, HAL 2nd Stage', pincode: '560008', receiver: 'Sneha Patil', phone: '9036246914', details: { kind: 'Home', house: '18', floor: '', building: '', landmark: '', street: '4th Cross' } },
  { id: 'work', label: 'Work', line: '402, floor 4, Orchid Business Park, 80 Feet Road, Koramangala', pincode: '560034', receiver: 'Sneha Patil', phone: '9036246914', details: { kind: 'Work', house: '402', floor: '4', building: 'Orchid Business Park', landmark: '', street: '80 Feet Road' } },
  { id: 'parents', label: 'Parents', line: '17, Rose Garden Layout, 2nd Cross, Whitefield', pincode: '560066', receiver: 'Vandana Patil', phone: '9845012345', details: { kind: 'Other', house: '17', floor: '', building: 'Rose Garden Layout', landmark: '', street: '2nd Cross' } },
];

/** Areas we know the name and map position of. */
const knownPlaces: DeliveryLocation[] = ([
  ['Indiranagar', 'Bengaluru', '560038', 12.9784, 77.6408],
  ['HAL 2nd Stage', 'Bengaluru', '560008', 12.9688, 77.645],
  ['Koramangala', 'Bengaluru', '560034', 12.9352, 77.6245],
  ['Koramangala 5th Block', 'Bengaluru', '560095', 12.9345, 77.619],
  ['HSR Layout', 'Bengaluru', '560102', 12.9116, 77.6389],
  ['Whitefield', 'Bengaluru', '560066', 12.9698, 77.75],
  ['Fort', 'Mumbai', '400001', 18.935, 72.836],
] as [string, string, string, number, number][]).map(([label, city, pincode, lat, lng]) => ({ id: `area-${pincode}`, label, line: `${city} ${pincode}`, pincode, at: { lat, lng } }));

/** Areas people can search for: the known ones, plus every other pincode a store delivers to, under the store's name. */
export const places: DeliveryLocation[] = [
  ...knownPlaces,
  ...stores.flatMap((s) => s.pincodes.filter((pin) => !knownPlaces.some((p) => p.pincode === pin)).map((pin) => ({ id: `area-${pin}`, label: s.name.replace(/^ZapKart /, ''), line: `Pincode ${pin}`, pincode: pin }))),
];

/** Where a new visitor starts: the first area a store delivers to. */
export const firstPlace = places.find((p) => storeFor(p.pincode)) ?? places[0];

/** Areas that match a name, city or pincode. A full pincode we don't know comes back as itself. */
export function searchPlaces(query: string): DeliveryLocation[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const found = places.filter((p) => `${p.label} ${p.line}`.toLowerCase().split(/\s+/).some((_, i, words) => words.slice(i).join(' ').startsWith(q)));
  return found.length || !/^[1-9]\d{5}$/.test(q) ? found : [{ id: `area-${q}`, label: q, line: 'Pincode', pincode: q }];
}

/* ------------------------------------------------------------------ Search */

/** Only words that find something. */
export const popularSearches = ['Milk', 'Atta', 'Noodles', 'Eggs', 'Chai'].filter((word) => searchProducts(word).length > 0);

/** Ranks name matches first, then brand, category and keywords. Every typed word has to match. */
export function searchProducts(query: string): Product[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return products
    .map((p) => {
      const name = p.name.toLowerCase();
      const rest = [p.brand, p.subcategory, findCategory(p.categoryId)?.name, ...(p.keywords ?? [])].join(' ').toLowerCase();
      const scores = words.map((w) => (name.startsWith(w) ? 4 : name.includes(` ${w}`) ? 3 : name.includes(w) ? 2 : rest.includes(w) ? 1 : 0));
      return { p, score: scores.some((s) => s === 0) ? 0 : scores.reduce<number>((a, b) => a + b, 0) };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || b.p.ratingCount - a.p.ratingCount)
    .map((r) => r.p);
}
