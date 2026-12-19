/**
 * All sample content for the ZapKart design prototype: categories, products, offers, reviews,
 * stores and addresses. Brands, people and prices are made up. Photos are AI-generated stand-ins.
 */
import { Apple, Candy, Coffee, Croissant, Milk, Popcorn, SoapDispenserDroplet, Soup, SprayCan, Wheat } from 'lucide-react';
import type { BillRules, Category, DeliveryLocation, Diet, Fact, Pack, Product, Review, StoreBranch, Tint } from '@/zapkart/store/types';
import type { HeroSlide } from '@/zapkart/store/Promo';
import { discountPercent, isSoldOut, rupees } from '@/zapkart/store/format';

/* -------------------------------------------------------------- Shop rules */

export const billRules: BillRules = { freeDeliveryFrom: 199, deliveryFee: 25, handlingFee: 5 };

/** Most units of one pack a customer can order at once. */
export const maxPerItem = 10;

/** Smallest order in rupees, before delivery and handling. */
export const minOrder = 49;

/* -------------------------------------------------------------- Categories */

const photo = (name: string) => `images/products/${name}.webp`;
/** The same photo without the empty margin around it, for cards that place products freely. */
const cutout = (name: string) => `images/cutouts/${name}.webp`;

export const categories: Category[] = [
  { id: 'produce', name: 'Fruits & vegetables', shortName: 'Fresh produce', image: 'images/categories/produce.webp', icon: Apple, tint: 'mint', subcategories: ['Vegetables', 'Fruits', 'Herbs & leaves'] },
  { id: 'dairy', name: 'Dairy & eggs', shortName: 'Dairy & eggs', image: 'images/categories/dairy.webp', icon: Milk, tint: 'sky', subcategories: ['Milk', 'Curd & paneer', 'Eggs', 'Butter & cheese'] },
  { id: 'bakery', name: 'Bread & biscuits', shortName: 'Bakery', image: photo('cookies'), icon: Croissant, tint: 'butter', subcategories: ['Bread & pav', 'Cookies & rusk'] },
  { id: 'staples', name: 'Atta, rice & dal', shortName: 'Staples', image: 'images/categories/staples.webp', icon: Wheat, tint: 'oat', subcategories: ['Atta', 'Rice & dal', 'Oil & salt'] },
  { id: 'snacks', name: 'Chips & namkeen', shortName: 'Snacks', image: photo('chips'), icon: Popcorn, tint: 'peach', subcategories: ['Chips', 'Namkeen', 'Nuts & makhana'] },
  { id: 'drinks', name: 'Tea, coffee & drinks', shortName: 'Tea & drinks', image: photo('tea'), icon: Coffee, tint: 'lilac', subcategories: ['Tea & coffee', 'Cold drinks'] },
  { id: 'instant', name: 'Noodles & instant food', shortName: 'Instant food', image: photo('noodles'), icon: Soup, tint: 'butter', subcategories: ['Noodles', 'Breakfast mixes', 'Soups'] },
  { id: 'sweets', name: 'Chocolates & sweets', shortName: 'Sweets', image: photo('chocolate'), icon: Candy, tint: 'rose', subcategories: ['Chocolates', 'Indian sweets'] },
  { id: 'cleaning', name: 'Cleaning & laundry', shortName: 'Cleaning', image: 'images/categories/cleaning.webp', icon: SprayCan, tint: 'sky', subcategories: ['Dishwash', 'Laundry', 'Floor & surfaces'] },
  { id: 'personal', name: 'Bath & personal care', shortName: 'Personal care', image: 'images/categories/personal.webp', icon: SoapDispenserDroplet, tint: 'lilac', subcategories: ['Bath & hands', 'Hair', 'Oral care'] },
];

/* ---------------------------------------------------------------- Products */

/** [label, quantity, unit, price, mrp, stock] */
type PackRow = [string, number, Pack['unit'], number, number, number];
const packs = (...rows: PackRow[]): Pack[] =>
  rows.map(([label, quantity, unit, price, mrp, stock]) => ({ id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'), label, quantity, unit, price, mrp, stock }));

const facts = (shelfLife: string, storage: string): Fact[] => [
  { term: 'Shelf life', detail: shelfLife },
  { term: 'Storage', detail: storage },
  { term: 'Country of origin', detail: 'India' },
];

interface Draft {
  id: string;
  name: string;
  brand?: string;
  in: [categoryId: string, subcategory: string];
  hasPhoto?: boolean;
  diet?: Diet;
  packs: Pack[];
  rating: [score: number, count: number];
  about: string;
  highlights: string[];
  facts: Fact[];
  keywords?: string[];
}

const product = ({ in: [categoryId, subcategory], hasPhoto, rating: [rating, ratingCount], about, ...rest }: Draft): Product => ({
  ...rest,
  categoryId,
  subcategory,
  image: hasPhoto ? photo(rest.id) : undefined,
  rating,
  ratingCount,
  description: about,
});

const cool = 'Keep refrigerated below 5°C';
const dry = 'Keep in a cool, dry place';

export const products: Product[] = [
  /* Fruits & vegetables */
  product({ id: 'tomato', name: 'Tomatoes', in: ['produce', 'Vegetables'], hasPhoto: true, diet: 'veg', packs: packs(['500 g', 500, 'g', 24, 30, 40], ['1 kg', 1000, 'g', 46, 60, 22]), rating: [4.3, 1284], about: 'Firm, ripe hybrid tomatoes for curries, chutneys and salads.', highlights: ['Sorted by hand', 'Firm and ripe', 'Good for gravies'], facts: facts('3 to 4 days', 'Room temperature, away from sunlight'), keywords: ['tamatar', 'sabzi', 'vegetable'] }),
  product({ id: 'onion', name: 'Onions', in: ['produce', 'Vegetables'], hasPhoto: true, diet: 'veg', packs: packs(['1 kg', 1000, 'g', 38, 46, 60], ['2 kg', 2000, 'g', 74, 92, 25]), rating: [4.2, 1630], about: 'Medium red onions with dry, papery skin. A base for almost every curry.', highlights: ['Dry outer skin', 'Medium size', 'Keeps for two weeks'], facts: facts('2 weeks', 'Cool, airy place'), keywords: ['pyaz', 'sabzi', 'vegetable'] }),
  product({ id: 'potato', name: 'Potatoes', in: ['produce', 'Vegetables'], hasPhoto: true, diet: 'veg', packs: packs(['1 kg', 1000, 'g', 32, 38, 55], ['2 kg', 2000, 'g', 62, 76, 30]), rating: [4.4, 1472], about: 'Everyday potatoes that hold their shape in sabzi and crisp up well when fried.', highlights: ['Washed and sorted', 'Even size', 'Good for frying'], facts: facts('2 weeks', 'Cool, dark place'), keywords: ['aloo', 'sabzi', 'vegetable'] }),
  product({ id: 'banana', name: 'Robusta bananas', in: ['produce', 'Fruits'], hasPhoto: true, diet: 'veg', packs: packs(['6 pieces', 6, 'pc', 42, 48, 24]), rating: [4.5, 2210], about: 'Naturally sweet bananas, sent slightly green so they ripen at home.', highlights: ['Ripens in 1 to 2 days', 'Easy breakfast fruit', 'Pack of six'], facts: facts('3 to 4 days', 'Room temperature'), keywords: ['kela', 'fruit', 'breakfast'] }),
  product({ id: 'apple', name: 'Shimla apples', in: ['produce', 'Fruits'], hasPhoto: true, diet: 'veg', packs: packs(['4 pieces', 4, 'pc', 129, 160, 4]), rating: [4.4, 846], about: 'Crisp, sweet apples from the hills of Himachal.', highlights: ['Crisp bite', 'Naturally sweet', 'Pack of four'], facts: facts('7 to 10 days', 'Refrigerate for longer life'), keywords: ['seb', 'fruit'] }),
  product({ id: 'coriander', name: 'Coriander leaves', in: ['produce', 'Herbs & leaves'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 12, 15, 3]), rating: [4.1, 958], about: 'A fresh green bunch for garnish, chutney and marinades.', highlights: ['Fresh bunch', 'Strong aroma', 'Roots trimmed'], facts: facts('2 days', 'Wrap in a damp cloth and refrigerate'), keywords: ['dhaniya', 'kothmir', 'herb'] }),
  product({ id: 'lemon', name: 'Lemons', in: ['produce', 'Vegetables'], diet: 'veg', packs: packs(['4 pieces', 4, 'pc', 18, 22, 30]), rating: [4.3, 612], about: 'Thin-skinned, juicy lemons for nimbu pani, dal and salads.', highlights: ['Juicy', 'Thin skin', 'Pack of four'], facts: facts('7 days', 'Room temperature or refrigerate'), keywords: ['nimbu', 'lime'] }),
  product({ id: 'spinach', name: 'Spinach', in: ['produce', 'Herbs & leaves'], diet: 'veg', packs: packs(['250 g', 250, 'g', 22, 28, 18]), rating: [4.0, 431], about: 'Tender palak leaves for palak paneer, dal and parathas.', highlights: ['Tender leaves', 'Cleaned bunch', 'Cooks in minutes'], facts: facts('2 days', cool), keywords: ['palak', 'saag', 'leafy'] }),

  /* Dairy & eggs */
  product({ id: 'milk', name: 'Toned milk', brand: 'Morningfold', in: ['dairy', 'Milk'], hasPhoto: true, diet: 'veg', packs: packs(['500 ml', 500, 'ml', 28, 29, 80], ['1 litre', 1000, 'ml', 54, 58, 45], ['6 × 500 ml', 3000, 'ml', 159, 174, 12]), rating: [4.6, 5120], about: 'Pasteurised toned milk with 3% fat. Good for tea, coffee and setting curd at home.', highlights: ['3% fat, 8.5% SNF', 'Pasteurised and homogenised', 'Delivered chilled'], facts: facts('2 days', cool), keywords: ['doodh', 'breakfast', 'chai'] }),
  product({ id: 'curd', name: 'Dahi', brand: 'Morningfold', in: ['dairy', 'Curd & paneer'], hasPhoto: true, diet: 'veg', packs: packs(['400 g', 400, 'g', 36, 40, 34]), rating: [4.5, 1893], about: 'Thick, mild curd set from toned milk. Use it for raita, lassi or with rice.', highlights: ['Thick set', 'Mild taste', 'Live cultures'], facts: facts('7 days', cool), keywords: ['curd', 'yogurt', 'yoghurt'] }),
  product({ id: 'paneer', name: 'Fresh paneer', brand: 'Morningfold', in: ['dairy', 'Curd & paneer'], hasPhoto: true, diet: 'veg', packs: packs(['200 g', 200, 'g', 88, 98, 16]), rating: [4.4, 1356], about: 'Soft paneer that stays whole in gravy and browns well on a tawa.', highlights: ['Soft texture', '18 g protein per 100 g', 'Vacuum packed'], facts: facts('10 days', cool), keywords: ['cottage cheese', 'protein'] }),
  product({ id: 'eggs', name: 'Farm eggs', in: ['dairy', 'Eggs'], hasPhoto: true, diet: 'non-veg', packs: packs(['6 eggs', 6, 'pc', 54, 60, 28], ['12 eggs', 12, 'pc', 102, 120, 15]), rating: [4.5, 2745], about: 'Brown eggs, checked for cracks before they are packed.', highlights: ['Crack-checked', 'Packed in a tray', 'About 6 g protein each'], facts: facts('2 weeks', cool), keywords: ['anda', 'breakfast', 'protein'] }),
  product({ id: 'butter', name: 'Salted butter', brand: 'Morningfold', in: ['dairy', 'Butter & cheese'], diet: 'veg', packs: packs(['100 g', 100, 'g', 58, 62, 26], ['500 g', 500, 'g', 278, 305, 8]), rating: [4.7, 2033], about: 'Creamy salted butter for toast, pav bhaji and parathas.', highlights: ['80% milk fat', 'Lightly salted', 'Spreads easily'], facts: facts('6 months', cool), keywords: ['makhan', 'breakfast'] }),
  product({ id: 'cheese', name: 'Cheese slices', brand: 'Morningfold', in: ['dairy', 'Butter & cheese'], diet: 'veg', packs: packs(['10 slices', 10, 'pc', 132, 150, 0]), rating: [4.3, 740], about: 'Individually wrapped slices for sandwiches and burgers.', highlights: ['Ten wrapped slices', 'Melts evenly', 'Good for lunchboxes'], facts: facts('6 months', cool), keywords: ['sandwich'] }),

  /* Bread & biscuits */
  product({ id: 'bread', name: 'Brown bread', brand: 'Oven & Oak', in: ['bakery', 'Bread & pav'], hasPhoto: true, diet: 'veg', packs: packs(['400 g', 400, 'g', 46, 52, 20]), rating: [4.3, 1678], about: 'Soft sliced brown bread made with whole wheat flour.', highlights: ['Made with whole wheat', 'Soft slices', 'Good for toast'], facts: facts('4 days', dry), keywords: ['breakfast', 'toast', 'sandwich'] }),
  product({ id: 'cookies', name: 'Choco chip cookies', brand: 'Crumb Street', in: ['bakery', 'Cookies & rusk'], hasPhoto: true, diet: 'veg', packs: packs(['283 g', 283, 'g', 95, 115, 18]), rating: [4.6, 1120], about: 'Crunchy butter cookies with plenty of chocolate chips.', highlights: ['Real chocolate chips', 'Crunchy bake', 'Goes well with chai'], facts: facts('6 months', dry), keywords: ['biscuit', 'chai', 'snack'] }),
  product({ id: 'pav', name: 'Ladi pav', brand: 'Oven & Oak', in: ['bakery', 'Bread & pav'], diet: 'veg', packs: packs(['6 pieces', 6, 'pc', 30, 34, 14]), rating: [4.2, 524], about: 'Pillowy pav for pav bhaji, vada pav and misal.', highlights: ['Pull-apart', 'Soft crumb', 'Pack of six'], facts: facts('3 days', dry), keywords: ['bun', 'pav bhaji'] }),
  product({ id: 'rusk', name: 'Elaichi rusk', brand: 'Crumb Street', in: ['bakery', 'Cookies & rusk'], diet: 'veg', packs: packs(['300 g', 300, 'g', 54, 65, 21]), rating: [4.4, 689], about: 'Twice-baked rusk with a hint of cardamom, made for dunking.', highlights: ['Cardamom flavour', 'Crisp', 'Good with tea'], facts: facts('5 months', dry), keywords: ['toast', 'chai'] }),

  /* Atta, rice & dal */
  product({ id: 'atta', name: 'Whole wheat atta', brand: 'Chakki Lane', in: ['staples', 'Atta'], hasPhoto: true, diet: 'veg', packs: packs(['5 kg', 5000, 'g', 265, 310, 14], ['10 kg', 10000, 'g', 515, 610, 6]), rating: [4.6, 3204], about: 'Stone-ground atta for rotis that stay soft in the lunchbox.', highlights: ['Stone ground', 'No added maida', 'Soft rotis'], facts: facts('3 months', dry), keywords: ['flour', 'roti', 'chapati', 'gehu'] }),
  product({ id: 'basmati', name: 'Basmati rice', brand: 'Chakki Lane', in: ['staples', 'Rice & dal'], diet: 'veg', packs: packs(['1 kg', 1000, 'g', 139, 168, 19], ['5 kg', 5000, 'g', 665, 820, 7]), rating: [4.5, 1410], about: 'Long-grain aged basmati for biryani and pulao.', highlights: ['Aged 12 months', 'Long grain', 'Cooks separate'], facts: facts('12 months', dry), keywords: ['chawal', 'biryani'] }),
  product({ id: 'toor-dal', name: 'Toor dal', brand: 'Chakki Lane', in: ['staples', 'Rice & dal'], diet: 'veg', packs: packs(['1 kg', 1000, 'g', 158, 185, 23]), rating: [4.4, 1187], about: 'Unpolished split pigeon peas for everyday dal and sambar.', highlights: ['Unpolished', 'Cooks quickly', '22 g protein per 100 g'], facts: facts('6 months', dry), keywords: ['arhar', 'lentil', 'sambar'] }),
  product({ id: 'sunflower-oil', name: 'Sunflower oil', brand: 'Chakki Lane', in: ['staples', 'Oil & salt'], diet: 'veg', packs: packs(['1 litre', 1000, 'ml', 149, 170, 27]), rating: [4.3, 903], about: 'Light refined oil for daily cooking and deep frying.', highlights: ['Light taste', 'High smoke point', 'Vitamin A and D added'], facts: facts('9 months', dry), keywords: ['tel', 'cooking oil'] }),
  product({ id: 'salt', name: 'Iodised salt', brand: 'Chakki Lane', in: ['staples', 'Oil & salt'], diet: 'veg', packs: packs(['1 kg', 1000, 'g', 25, 28, 60]), rating: [4.6, 1540], about: 'Free-flowing iodised salt for everyday cooking.', highlights: ['Iodised', 'Free flowing', 'Resealable pack'], facts: facts('24 months', dry), keywords: ['namak'] }),

  /* Chips & namkeen */
  product({ id: 'chips', name: 'Masala chips', brand: 'Khasta Club', in: ['snacks', 'Chips'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 42, 50, 36]), rating: [4.4, 1985], about: 'Thin potato chips dusted with a tangy masala.', highlights: ['Tangy masala', 'Thin and crisp', 'Party size'], facts: facts('4 months', dry), keywords: ['wafers', 'crisps', 'snack', 'party'] }),
  product({ id: 'chips-tomato', name: 'Tangy tomato chips', brand: 'Khasta Club', in: ['snacks', 'Chips'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 42, 50, 28]), rating: [4.3, 1240], about: 'Thin potato chips with ripe tomato and a little chilli.', highlights: ['Ripe tomato', 'Thin and crisp', 'Party size'], facts: facts('4 months', dry), keywords: ['wafers', 'crisps', 'snack', 'tamatar'] }),
  product({ id: 'chips-mint', name: 'Pudina mint chips', brand: 'Khasta Club', in: ['snacks', 'Chips'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 42, 50, 31]), rating: [4.4, 1106], about: 'Thin potato chips with cool mint and green chilli.', highlights: ['Cool mint', 'Thin and crisp', 'Party size'], facts: facts('4 months', dry), keywords: ['wafers', 'crisps', 'snack', 'pudina'] }),
  product({ id: 'chips-onion', name: 'Cream and onion chips', brand: 'Khasta Club', in: ['snacks', 'Chips'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 42, 50, 24]), rating: [4.5, 1672], about: 'Thin potato chips with mild cream and spring onion.', highlights: ['Mild and creamy', 'Thin and crisp', 'Party size'], facts: facts('4 months', dry), keywords: ['wafers', 'crisps', 'snack', 'pyaz'] }),
  product({ id: 'chips-lime', name: 'Chilli lime chips', brand: 'Khasta Club', in: ['snacks', 'Chips'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 42, 50, 19]), rating: [4.3, 864], about: 'Thin potato chips with red chilli and a squeeze of lime.', highlights: ['Hot and sour', 'Thin and crisp', 'Party size'], facts: facts('4 months', dry), keywords: ['wafers', 'crisps', 'snack', 'nimbu'] }),
  product({ id: 'chips-pepper', name: 'Black pepper chips', brand: 'Khasta Club', in: ['snacks', 'Chips'], hasPhoto: true, diet: 'veg', packs: packs(['100 g', 100, 'g', 42, 50, 22]), rating: [4.2, 593], about: 'Thin potato chips with coarse black pepper and sea salt.', highlights: ['Coarse pepper', 'Thin and crisp', 'Party size'], facts: facts('4 months', dry), keywords: ['wafers', 'crisps', 'snack', 'kali mirch'] }),
  product({ id: 'bhujia', name: 'Aloo bhujia', brand: 'Khasta Club', in: ['snacks', 'Namkeen'], hasPhoto: true, diet: 'veg', packs: packs(['200 g', 200, 'g', 60, 72, 24]), rating: [4.5, 1366], about: 'Crunchy potato and gram flour sev with mint and spice.', highlights: ['Mint and spice', 'Very crunchy', 'Good with chai'], facts: facts('5 months', dry), keywords: ['sev', 'namkeen', 'snack', 'chai'] }),
  product({ id: 'makhana', name: 'Roasted makhana', brand: 'Khasta Club', in: ['snacks', 'Nuts & makhana'], hasPhoto: true, diet: 'veg', packs: packs(['80 g', 80, 'g', 129, 160, 0]), rating: [4.3, 702], about: 'Fox nuts roasted until crisp and lightly seasoned.', highlights: ['Roasted, not fried', 'Light snack', 'Lightly seasoned'], facts: facts('6 months', dry), keywords: ['fox nuts', 'lotus seeds', 'snack'] }),
  product({ id: 'peanuts', name: 'Salted peanuts', brand: 'Khasta Club', in: ['snacks', 'Nuts & makhana'], diet: 'veg', packs: packs(['150 g', 150, 'g', 46, 55, 31]), rating: [4.2, 498], about: 'Roasted peanuts with just enough salt.', highlights: ['Dry roasted', 'Lightly salted', '25 g protein per 100 g'], facts: facts('4 months', dry), keywords: ['moongphali', 'nuts', 'snack'] }),

  /* Tea, coffee & drinks */
  product({ id: 'tea', name: 'Assam tea', brand: 'Kadak Corner', in: ['drinks', 'Tea & coffee'], hasPhoto: true, diet: 'veg', packs: packs(['250 g', 250, 'g', 142, 165, 22], ['500 g', 500, 'g', 275, 325, 9]), rating: [4.7, 2468], about: 'Strong CTC leaf from Assam for a proper cutting chai.', highlights: ['Strong CTC leaf', 'Deep colour', 'About 120 cups per 250 g'], facts: facts('12 months', dry), keywords: ['chai', 'chaipatti', 'breakfast'] }),
  product({ id: 'soda', name: 'Lime soda', brand: 'Nimbu Theory', in: ['drinks', 'Cold drinks'], hasPhoto: true, diet: 'veg', packs: packs(['300 ml', 300, 'ml', 35, 40, 48], ['6 × 300 ml', 1800, 'ml', 198, 240, 10]), rating: [4.4, 1034], about: 'Fizzy lime soda, sweet and salty like the one at the corner stall.', highlights: ['Real lime juice', 'Sweet and salty', 'Delivered chilled'], facts: facts('6 months', 'Best served chilled'), keywords: ['cold drink', 'nimbu', 'party'] }),
  product({ id: 'coffee', name: 'Filter coffee powder', brand: 'Kadak Corner', in: ['drinks', 'Tea & coffee'], diet: 'veg', packs: packs(['200 g', 200, 'g', 168, 195, 17]), rating: [4.6, 876], about: 'Medium roast with 20% chicory for a thick South Indian decoction.', highlights: ['80% coffee, 20% chicory', 'Medium roast', 'Freshly ground'], facts: facts('6 months', dry), keywords: ['kaapi', 'breakfast'] }),
  product({ id: 'coconut-water', name: 'Tender coconut water', brand: 'Nimbu Theory', in: ['drinks', 'Cold drinks'], diet: 'veg', packs: packs(['200 ml', 200, 'ml', 45, 52, 33]), rating: [4.2, 567], about: 'Coconut water with nothing added.', highlights: ['No added sugar', 'Single serve', 'Delivered chilled'], facts: facts('6 months', 'Best served chilled'), keywords: ['nariyal pani'] }),

  /* Noodles & instant food */
  product({ id: 'noodles', name: 'Masala noodles', brand: 'Slurp Lane', in: ['instant', 'Noodles'], hasPhoto: true, diet: 'veg', packs: packs(['4 × 70 g', 280, 'g', 54, 64, 50]), rating: [4.6, 3877], about: 'Curly masala noodles with a spice sachet in every pack. Four packs inside.', highlights: ['Four packs', 'Cooks in 3 minutes', 'Masala sachet inside'], facts: facts('8 months', dry), keywords: ['instant', 'snack'] }),
  product({ id: 'poha', name: 'Thick poha', brand: 'Chakki Lane', in: ['instant', 'Breakfast mixes'], diet: 'veg', packs: packs(['500 g', 500, 'g', 42, 50, 25]), rating: [4.4, 655], about: 'Thick flattened rice that stays fluffy after soaking.', highlights: ['Stays fluffy', 'Thick flakes', 'Quick breakfast'], facts: facts('6 months', dry), keywords: ['flattened rice', 'breakfast', 'aval'] }),
  product({ id: 'upma-mix', name: 'Rava upma mix', brand: 'Slurp Lane', in: ['instant', 'Breakfast mixes'], diet: 'veg', packs: packs(['200 g', 200, 'g', 48, 58, 19]), rating: [4.1, 322], about: 'Roasted rava with curry leaves and mustard. Add hot water and wait five minutes.', highlights: ['Ready in 5 minutes', 'Serves three', 'Only needs water'], facts: facts('9 months', dry), keywords: ['breakfast', 'sooji'] }),
  product({ id: 'tomato-soup', name: 'Tomato soup mix', brand: 'Slurp Lane', in: ['instant', 'Soups'], diet: 'veg', packs: packs(['4 sachets', 4, 'pc', 40, 48, 22]), rating: [4.0, 288], about: 'Single-cup tomato soup sachets for rainy evenings.', highlights: ['Four single cups', 'Just add hot water', 'Ready in 1 minute'], facts: facts('9 months', dry), keywords: ['instant'] }),

  /* Chocolates & sweets */
  product({ id: 'chocolate', name: 'Dark chocolate 70%', brand: 'Crumb Street', in: ['sweets', 'Chocolates'], hasPhoto: true, diet: 'veg', packs: packs(['80 g', 80, 'g', 99, 125, 5]), rating: [4.7, 934], about: 'Smooth 70% dark chocolate with low bitterness.', highlights: ['70% cocoa', 'Smooth finish', 'Good for baking'], facts: facts('9 months', dry), keywords: ['cocoa', 'gift'] }),
  product({ id: 'gulab-jamun', name: 'Gulab jamun', brand: 'Crumb Street', in: ['sweets', 'Indian sweets'], diet: 'veg', packs: packs(['500 g tin', 500, 'g', 132, 155, 13]), rating: [4.3, 541], about: 'Soft khoya dumplings in cardamom syrup. Warm before serving.', highlights: ['About 10 pieces', 'Cardamom syrup', 'Ready to serve'], facts: facts('9 months', dry), keywords: ['mithai', 'dessert', 'festival'] }),
  product({ id: 'soan-papdi', name: 'Soan papdi', brand: 'Crumb Street', in: ['sweets', 'Indian sweets'], diet: 'veg', packs: packs(['250 g', 250, 'g', 84, 99, 20]), rating: [4.1, 376], about: 'Flaky sweet topped with pistachio.', highlights: ['Flaky layers', 'Pistachio topping', 'Gift box'], facts: facts('6 months', dry), keywords: ['mithai', 'festival', 'gift'] }),

  /* Cleaning & laundry */
  product({ id: 'dishwash', name: 'Lemon dishwash liquid', brand: 'Saaf Street', in: ['cleaning', 'Dishwash'], packs: packs(['500 ml', 500, 'ml', 104, 125, 26]), rating: [4.5, 1211], about: 'Cuts through oil with one spoon in a bowl of water.', highlights: ['Cuts grease', 'Gentle on hands', 'Lemon scent'], facts: facts('24 months', 'Keep away from children'), keywords: ['utensil', 'soap'] }),
  product({ id: 'laundry-liquid', name: 'Laundry liquid', brand: 'Saaf Street', in: ['cleaning', 'Laundry'], packs: packs(['1 litre', 1000, 'ml', 215, 255, 15]), rating: [4.4, 832], about: 'For top-load and front-load machines. Leaves no powder marks.', highlights: ['Top and front load', 'No residue', 'About 20 washes'], facts: facts('24 months', 'Keep away from children'), keywords: ['detergent', 'washing'] }),
  product({ id: 'floor-cleaner', name: 'Neem floor cleaner', brand: 'Saaf Street', in: ['cleaning', 'Floor & surfaces'], packs: packs(['1 litre', 1000, 'ml', 178, 210, 18]), rating: [4.3, 640], about: 'Neem and pine floor cleaner for tiles, marble and mosaic.', highlights: ['Neem and pine', 'Safe on marble', 'One capful per bucket'], facts: facts('24 months', 'Keep away from children'), keywords: ['phenyl', 'mop'] }),

  /* Bath & personal care */
  product({ id: 'handwash', name: 'Tulsi handwash', brand: 'Saaf Street', in: ['personal', 'Bath & hands'], packs: packs(['200 ml', 200, 'ml', 79, 95, 24]), rating: [4.4, 715], about: 'Mild liquid handwash with tulsi. Rinses off quickly.', highlights: ['Mild on skin', 'Pump bottle', 'Tulsi scent'], facts: facts('24 months', dry), keywords: ['soap'] }),
  product({ id: 'shampoo', name: 'Amla shampoo', brand: 'Saaf Street', in: ['personal', 'Hair'], packs: packs(['180 ml', 180, 'ml', 162, 195, 11]), rating: [4.2, 468], about: 'Everyday shampoo with amla and bhringraj.', highlights: ['For daily use', 'No parabens', 'All hair types'], facts: facts('24 months', dry), keywords: ['hair'] }),
  product({ id: 'toothpaste', name: 'Clove toothpaste', brand: 'Saaf Street', in: ['personal', 'Oral care'], packs: packs(['150 g', 150, 'g', 92, 110, 29]), rating: [4.5, 1022], about: 'Fluoride toothpaste with clove and mint.', highlights: ['With fluoride', 'Clove and mint', 'Family pack'], facts: facts('24 months', dry), keywords: ['dental', 'brush'] }),
];

const byId = new Map(products.map((p) => [p.id, p]));
export const findProduct = (id: string) => byId.get(id);
export const findCategory = (id: string) => categories.find((c) => c.id === id);
export const productsIn = (categoryId: string) => products.filter((p) => p.categoryId === categoryId);
const pick = (...ids: string[]) => ids.map((id) => byId.get(id)).filter((p): p is Product => p !== undefined);

export const lowestPrice = (categoryId: string) => Math.min(...productsIn(categoryId).flatMap((p) => p.packs.map((k) => k.price)));
const topDiscount = (list: Product[]) => Math.max(...list.flatMap((p) => p.packs.map((k) => discountPercent(k.price, k.mrp))));
const firstPack = (id: string) => pick(id)[0].packs[0];

/* --------------------------------------------------------------- Home page */

export const heroSlides = ({ etaMinutes, open, opensAt }: Pick<StoreBranch, 'etaMinutes' | 'open' | 'opensAt'>): HeroSlide[] => [
  { id: 'groceries', title: open ? `Groceries at your door in ${etaMinutes} minutes` : `Fill your cart now, order from ${opensAt}`, text: 'Fruit, vegetables, milk and daily basics from the ZapKart store near you.', cta: 'Shop fresh produce', to: '/category/produce', tint: 'mint', image: 'images/banners/hero-grocery.webp' },
  { id: 'breakfast', title: 'Breakfast before your first meeting', text: 'Milk, eggs, bread and fruit. Order when you wake up and eat ten minutes later.', cta: 'Shop dairy and eggs', to: '/category/dairy', tint: 'butter', image: 'images/banners/hero-breakfast.webp' },
  { id: 'snacks', title: 'Match tonight? Snacks are covered', text: `Chips, bhujia and cold lime soda, starting at ${rupees(firstPack('soda').price)}.`, cta: 'Shop snacks', to: '/category/snacks', tint: 'peach', cutouts: [photo('bhujia'), photo('chips'), photo('soda')] },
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
