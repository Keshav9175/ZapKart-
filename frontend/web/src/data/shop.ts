/**
 * All sample content for the ZapKart design prototype: categories, products, offers, reviews,
 * stores and addresses. Brands, people and prices are made up. Photos are AI-generated stand-ins.
 */
import type { BillRules, Category, DeliveryLocation, Product, Review, StoreBranch, Tint } from '@/zapkart/store/types';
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

export const lowestPrice = (categoryId: string) => Math.min(...productsIn(categoryId).flatMap((p) => p.packs.map((k) => k.price)));
const topDiscount = (list: Product[]) => Math.max(...list.flatMap((p) => p.packs.map((k) => discountPercent(k.price, k.mrp))));
/** The first pack of a product. undefined when the shop doesn't sell that product right now. */
const firstPack = (id: string) => pick(id)[0]?.packs[0];

/* --------------------------------------------------------------- Home page */

export const heroSlides = ({ etaMinutes, open, opensAt }: Pick<StoreBranch, 'etaMinutes' | 'open' | 'opensAt'>): HeroSlide[] => [
  { id: 'groceries', title: open ? `Groceries at your door in ${etaMinutes} minutes` : `Fill your cart now, order from ${opensAt}`, text: 'Fruit, vegetables, milk and daily basics from the ZapKart store near you.', cta: 'Shop fresh produce', to: '/category/produce', tint: 'mint', image: 'images/banners/hero-grocery.webp' },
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

export const offers: OfferData[] = [
  { id: 'sabzi', title: `Up to ${topDiscount(pick('tomato', 'onion', 'potato', 'coriander'))}% off this week’s sabzi`, text: 'Tomatoes, onions, potatoes and a bunch of dhaniya.', cta: 'Shop vegetables', to: '/category/produce', tint: 'mint', images: [cutout('coriander'), cutout('onion'), cutout('tomato'), cutout('potato')], size: 'large' },
  { id: 'chai', title: 'Chai and biscuits', text: `Assam tea and choco chip cookies, up to ${topDiscount(pick('tea', 'cookies'))}% off.`, cta: 'Shop tea', to: '/category/drinks', tint: 'lilac', images: [cutout('tea'), cutout('cookies')], size: 'wide' },
  { id: 'noodles', title: 'Masala noodles', text: 'Four packs inside', price: firstPack('noodles'), to: '/product/noodles', tint: 'butter', images: [cutout('noodles')], size: 'small' },
  { id: 'chocolate', title: 'Dark chocolate 70%', text: '80 g bar', price: firstPack('chocolate'), to: '/product/chocolate', tint: 'rose', images: [cutout('chocolate')], size: 'small' },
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
  { id: 'time', question: 'How long does delivery take?', answer: `About ${etaMinutes} minutes to your address. The time at the top of the page is always the current one.` },
  { id: 'cost', question: 'What does delivery cost?', answer: `${rupees(billRules.deliveryFee)}, or nothing on orders of ${rupees(billRules.freeDeliveryFrom)} or more. Every order also has a ${rupees(billRules.handlingFee)} handling fee.` },
  { id: 'price', question: 'Are prices higher than in a shop?', answer: 'No. Every price is at or below the MRP printed on the packet.' },
  { id: 'return', question: 'What if something is wrong or not fresh?', answer: 'Hand it back to the rider at the door, or report it from your order later. We refund it.' },
  { id: 'area', question: 'Do you deliver to my area?', answer: 'Select your location at the top of the page and search for your area or pincode. We show your nearest store right away.' },
];

/* ----------------------------------------------------------------- Reviews */

export const reviews: Review[] = [
  { id: 'r1', productId: 'milk', name: 'Kavya Nair', rating: 5, date: '2 Dec 2026', title: 'Always cold when it arrives', text: 'Packets never leak and the date is always fresh. Sets good thick curd too.' },
  { id: 'r2', productId: 'milk', name: 'Rohan Desai', rating: 4, date: '24 Nov 2026', title: 'Good for tea', text: 'A bit thin for coffee, but perfect for chai. The six pack saves a few rupees.' },
  { id: 'r3', productId: 'milk', name: 'Ishita Bose', rating: 5, date: '11 Nov 2026', title: 'My daily order', text: 'Delivery before 7 am has never been late for me.' },
  { id: 'r4', productId: 'atta', name: 'Sunita Yadav', rating: 5, date: '30 Nov 2026', title: 'Rotis stay soft', text: 'Even at lunch four hours later. Needs slightly more water than my old brand.' },
  { id: 'r5', productId: 'atta', name: 'Imran Qureshi', rating: 4, date: '18 Nov 2026', title: 'Good value', text: 'The 10 kg bag works out cheaper. Wish it had a zip lock.' },
  { id: 'r6', productId: 'tea', name: 'Dev Malhotra', rating: 5, date: '5 Dec 2026', title: 'Properly kadak', text: 'One spoon is enough for two cups. Strong colour and no bitterness.' },
];

/** How a rating splits into 5, 4, 3, 2 and 1 stars, in percent. Sample numbers that match the average. */
export function ratingSpread(rating: number): [number, number, number, number, number] {
  const five = Math.round((rating - 3.2) * 50);
  const [four, three, two] = [Math.round((100 - five) * 0.62), Math.round((100 - five) * 0.2), Math.round((100 - five) * 0.08)];
  return [five, four, three, two, 100 - five - four - three - two];
}

/* ----------------------------------------------------- Stores and addresses */

export const stores: StoreBranch[] = [
  { id: 'indiranagar', name: 'ZapKart Indiranagar', pincodes: ['560038', '560008'], etaMinutes: 9, open: true, opensAt: '6 am', unavailable: [] },
  { id: 'koramangala', name: 'ZapKart Koramangala', pincodes: ['560034', '560095'], etaMinutes: 13, open: true, opensAt: '6 am', unavailable: ['paneer', 'coriander', 'bread', 'apple', 'gulab-jamun'] },
  { id: 'hsr', name: 'ZapKart HSR Layout', pincodes: ['560102'], etaMinutes: 11, open: false, opensAt: '6 am', unavailable: ['eggs'] },
];

export const storeFor = (pincode: string) => stores.find((s) => s.pincodes.includes(pincode));

/** Saved addresses of the sample shopper. Home is the same as in the admin dashboard. */
export const addresses: DeliveryLocation[] = [
  { id: 'home', label: 'Home', line: '18, 4th Cross, HAL 2nd Stage', pincode: '560008', receiver: 'Sneha Patil', phone: '9036246914', details: { kind: 'Home', house: '18', floor: '', building: '', landmark: '', street: '4th Cross' } },
  { id: 'work', label: 'Work', line: '402, floor 4, Orchid Business Park, 80 Feet Road, Koramangala', pincode: '560034', receiver: 'Sneha Patil', phone: '9036246914', details: { kind: 'Work', house: '402', floor: '4', building: 'Orchid Business Park', landmark: '', street: '80 Feet Road' } },
  { id: 'parents', label: 'Parents', line: '17, Rose Garden Layout, 2nd Cross, Whitefield', pincode: '560066', receiver: 'Vandana Patil', phone: '9845012345', details: { kind: 'Other', house: '17', floor: '', building: 'Rose Garden Layout', landmark: '', street: '2nd Cross' } },
];

/** Areas people can search for. The first is where a new visitor starts. */
export const places: DeliveryLocation[] = [
  ['Indiranagar', 'Bengaluru', '560038'],
  ['HAL 2nd Stage', 'Bengaluru', '560008'],
  ['Koramangala', 'Bengaluru', '560034'],
  ['Koramangala 5th Block', 'Bengaluru', '560095'],
  ['HSR Layout', 'Bengaluru', '560102'],
  ['Whitefield', 'Bengaluru', '560066'],
  ['Fort', 'Mumbai', '400001'],
].map(([label, city, pincode]) => ({ id: `area-${pincode}`, label, line: `${city} ${pincode}`, pincode }));

/** Areas that match a name, city or pincode. A full pincode we don't know comes back as itself. */
export function searchPlaces(query: string): DeliveryLocation[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const found = places.filter((p) => `${p.label} ${p.line}`.toLowerCase().split(/\s+/).some((_, i, words) => words.slice(i).join(' ').startsWith(q)));
  return found.length || !/^[1-9]\d{5}$/.test(q) ? found : [{ id: `area-${q}`, label: q, line: 'Pincode', pincode: q }];
}

/** Stand-in for the phone's location: always finds the same area after a short wait. */
export const detectPlace = () => new Promise<DeliveryLocation>((resolve) => window.setTimeout(() => resolve(places[1]), 900));

/* ------------------------------------------------------------------ Search */

export const popularSearches = ['Milk', 'Atta', 'Noodles', 'Eggs', 'Chai'];
export const recentSearches = ['Paneer', 'Brown bread'];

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
