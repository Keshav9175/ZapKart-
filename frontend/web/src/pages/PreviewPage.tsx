import { useState, type ReactNode } from 'react';
import { BadgeIndianRupee, ChevronDown, Grid2x2, Heart, House, Leaf, MapPin, Plus, Search, ShoppingCart, SlidersHorizontal, Trash2, Zap } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { sampleAccount } from '@/data/account';
import { accountLinks, menuLinks } from '@/layout/account-links';
import { mapTools } from '@/api/places';
import { addresses, bestSellers, searchPlaces, places, billRules, budget, budgetProducts, categories, faqs, findProduct, heroSlides, lowestPrice, offers, popularSearches, products, storeFor, stores, testimonials } from '@/data/shop';
import { coupons, TODAY } from '@/data/offers';
import { ShopProductCard } from '@/layout/ShopProductCard';
import {
  AccountButton, AccountDialog, AccountLayout, AccountLinkList, AccountPage, AddressForm, AddressRow, CodeForm, ConfirmDialog, NameFields, SettingRow, Switch, Art, Accordion, AccordionGroup, AddToCart, Alert, Avatar, Badge, BestSellerWheel, BillSummary, BottomNav, Breadcrumb, BudgetShelf, Button, ButtonLink, Card, CartButton, CartDrawer, CartItem,
  CategoryNav, CategoryTile, Checkbox, Chip, ChoiceCard, CloseButton, computeBill, Count, couponProblem, CouponRow, couponTerms, shownCoupons, DeliveryTime, DescriptionList, Drawer, EmptyState, Faq, Field, FreeDeliveryProgress,
  HeroCarousel, IconBox, Input, LocationButton, LocationPicker, Logo, MenuSelect, MobileCartBar, Modal, OfferCard, OfferGrid, PackSizeSelector, PlaceOption, Price, ProductCard,
  ProductFilters, ProductGallery, ProductGrid, ProductImage, ProductRow, Progress, RadioGroup, Rating, RatingLine, ReviewCard, ReviewSummary, SearchBar, SearchInput,
  SearchSuggestions, SectionHeader, Sheet, Skeleton, Slider, StickyBuyBar, StoreFooter, StoreHeader, StoryBanner, Testimonial, Text, TrustStrip, useToast, VegMark,
  type AccountMode, type ArtName, type CartLine, type FilterValue, type Pack, type Product, type SuggestionGroup, type Tint,
  FixRow, OrderRow, OrderSteps, RequestRow, RowsLoading,
  ArrivalBanner, CheckoutFact, CheckoutHeader, CheckoutItem, PaymentWays, PlacedMark, type PaymentWay,
} from '@/zapkart';
import { timeOf } from '@/data/order-rules';

const emptyStates: { art: ArtName; title: string; text: string; action: string }[] = [
  { art: 'empty-cart', title: 'Your cart is empty', text: 'Add ₹199 or more and delivery is free.', action: 'Start shopping' },
  { art: 'no-results', title: 'No matches for “quinoa”', text: 'Try a shorter word or browse a category.', action: 'Browse categories' },
  { art: 'no-service', title: 'We don’t deliver to 560066 yet', text: 'No ZapKart store is close enough to reach you in time.', action: 'Change location' },
  { art: 'closed', title: 'This store opens at 6 am', text: 'Fill your cart now and order in the morning.', action: 'Keep browsing' },
  { art: 'no-orders', title: 'No orders yet', text: 'Once you order, you can follow it here.', action: 'Start shopping' },
  { art: 'no-address', title: 'No saved address', text: 'Add one so we know which door to come to.', action: 'Add address' },
  { art: 'coming-soon', title: 'This screen comes next', text: 'We are still putting it together.', action: 'Back to home' },
];

/* ---------------------------------------------------------- Preview helpers */

function WheelDemo() {
  const [cart, setCart] = useState<Record<string, number>>({});
  return (
    <BestSellerWheel
      title="Most ordered near you"
      text="Drag to see the favourite from every aisle."
      pattern="images/patterns/groceries.svg"
      items={bestSellers((p) => p).map((b) => ({ ...b, pack: b.product.packs[0] }))}
      linkAs={Link}
      productTo={(p) => `/product/${p.id}`}
      categoryTo={(c) => `/category/${c.id}`}
      quantityOf={({ product }) => cart[product.id] ?? 0}
      maxOf={() => 10}
      onQuantityChange={({ product }, n) => setCart((c) => ({ ...c, [product.id]: n }))}
    />
  );
}

const groups = ['Foundations', 'Empty states', 'Actions', 'Form controls', 'Navigation', 'Feedback', 'Overlays', 'Header and search', 'Product', 'Home', 'Cart and location', 'Account', 'Product page', 'Footer'] as const;
type GroupName = (typeof groups)[number];
const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '-');

function Group({ name, children }: { name: GroupName; children: ReactNode }) {
  return (
    <section id={slug(name)} aria-labelledby={`${slug(name)}-title`} className="scroll-mt-20">
      <Text as="h2" variant="page-title" id={`${slug(name)}-title`} className="mb-4">{name}</Text>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}

/** One component with a labelled cell per state. */
function Demo({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-card border border-line bg-surface p-4 md:p-6">
      <Text as="h3" variant="section-title" className="mb-4">{name}</Text>
      <div className="flex min-w-0 flex-wrap items-start gap-x-8 gap-y-6">{children}</div>
    </div>
  );
}

function State({ label, wide, width, children }: { label: string; wide?: boolean; width?: number; children: ReactNode }) {
  return (
    <div className={wide ? 'w-full min-w-0' : 'min-w-0 max-w-full'} style={width ? { width } : undefined}>
      <Text as="p" variant="caption" className="mb-2">{label}</Text>
      {children}
    </div>
  );
}

const get = (id: string) => findProduct(id) ?? products[0];
const categoryOf = (p: Product) => categories.find((c) => c.id === p.categoryId) ?? categories[0];

const orderPhotos = (n: number) => ['tea', 'onion', 'cheese', 'curd', 'eggs', 'bread'].slice(0, n).map((id) => ({ name: get(id).name, src: get(id).image, tint: categoryOf(get(id)).tint, icon: categoryOf(get(id)).icon }));

/** ProductCard with its own quantity, so every state can sit side by side. */
function CardDemo({ id, start = 0, pack }: { id: string; start?: number; pack?: Partial<Pack> }) {
  const product = get(id);
  const shown = { ...product.packs[0], ...pack };
  const [quantity, setQuantity] = useState(start);
  const category = categoryOf(product);
  return <ProductCard product={product} pack={shown} tint={category.tint} fallbackIcon={category.icon} linkAs={Link} to={`/product/${id}`} quantity={quantity} max={Math.min(10, shown.stock)} onQuantityChange={setQuantity} />;
}

function AddDemo({ start, max, size, label }: { start: number; max: number; size?: 'md' | 'lg'; label?: string }) {
  const [quantity, setQuantity] = useState(start);
  return <AddToCart name="Toned milk" quantity={quantity} max={max} onChange={setQuantity} size={size} label={label} />;
}

function PayDemo({ cashOff }: { cashOff?: string }) {
  const [way, setWay] = useState<PaymentWay>('upi');
  return <PaymentWays value={way} onChange={setWay} cashOff={cashOff} />;
}

const line = (id: string, quantity: number, packIndex = 0): CartLine => ({ product: get(id), pack: get(id).packs[packIndex], quantity });

/** The coupon line for a cart of ₹240, with no shopper logged in. */
function CouponDemo({ start }: { start?: string }) {
  const [code, setCode] = useState<string | null>(start ?? null);
  const applied = coupons.find((c) => c.code === code);
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const at = { items: [{ categoryId: 'dairy', amount: 240 }], storeId: stores[0].id, deliveryFee: 0, now: TODAY, storeName: (id: string) => stores.find((s) => s.id === id)?.name ?? id, categoryName };
  const check = (wanted: string) => couponProblem(coupons.find((c) => c.code === wanted), at);
  return <CouponRow coupons={shownCoupons(coupons, at)} applied={applied} problem={applied && check(applied.code)} check={check} terms={(c) => couponTerms(c, categoryName)} onChange={setCode} />;
}

const typed: SuggestionGroup[] = [
  { id: 'products', label: 'Products', items: ['milk', 'butter', 'cheese'].map((id) => ({ id, label: get(id).name, meta: `${get(id).packs[0].label} · ₹${get(id).packs[0].price}`, image: get(id).image, icon: categoryOf(get(id)).icon, tint: 'sky' })) },
  { id: 'categories', label: 'Categories', items: [{ id: 'dairy', label: 'Dairy & eggs', image: categories[1].image, tint: 'sky' }] },
];
const untouched: SuggestionGroup[] = [{ id: 'popular', label: 'Popular near you', layout: 'chips', items: popularSearches.map((label) => ({ id: label, label, icon: Search })) }];

const tints: Tint[] = ['mint', 'butter', 'peach', 'sky', 'lilac', 'rose', 'oat'];
const greens = [['#F2FBF6', '--brand-25'], ['#E3F7EC', '--brand-50'], ['#CBEFDB', '--brand-100'], ['#6FD3A3', '--brand-300'], ['#03B066', '--brand-500 · logo green'], ['#02854D', '--brand-600 · buttons'], ['#007A47', '--brand-700 · links, hover'], ['#00613A', '--brand-800 · text on tint']];
const emptyFilters: FilterValue = { brands: [], maxPrice: 300, onOffer: false, inStock: false, vegOnly: false };

/* ------------------------------------------------------------------- Page */

/** Every storefront component and its states, on one page. */
export function PreviewPage() {
  const { toast } = useToast();
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [picker, setPicker] = useState(false);
  const [accountMode, setAccountMode] = useState<AccountMode>();
  const [location, setLocation] = useState(addresses[0]);
  const [saved, setSaved] = useState(addresses);
  const [pack, setPack] = useState(get('milk').packs[0].id);
  const [sort, setSort] = useState('popular');
  const [filters, setFilters] = useState<FilterValue>({ ...emptyFilters, brands: ['Morningfold'], onOffer: true });
  const [confirm, setConfirm] = useState(false);
  const [names, setNames] = useState({ first: 'Ananya', last: 'R2D2' });
  const [tab, setTab] = useState('home');
  const [quantities, setQuantities] = useState([2, 1, 4]);

  const base = [line('milk', 2, 1), line('tea', 1), line('apple', 4)];
  const lines = base.map((l, i) => ({ ...l, quantity: quantities[i] })).filter((l) => l.quantity > 0);
  const bill = computeBill(lines, billRules);
  const smallBill = computeBill([line('bread', 1), line('curd', 1)], billRules);
  const items = lines.map((l) => {
    const i = base.findIndex((b) => b.product.id === l.product.id);
    return (
      <CartItem key={l.product.id} line={l} tint={categoryOf(l.product).tint} fallbackIcon={categoryOf(l.product).icon} max={Math.min(10, l.pack.stock)}
        onQuantityChange={(n) => setQuantities((q) => q.map((v, j) => (j === i ? n : v)))} />
    );
  });
  const filterProps = { value: filters, onChange: setFilters, brands: ['Morningfold', 'Oven & Oak', 'Chakki Lane'], priceLimit: 300, resultCount: 12, onClear: () => setFilters(emptyFilters) };

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-[200] border-b border-line bg-surface">
        <div className="mn-container flex items-center gap-4 py-3">
          <Link to="/" aria-label="ZapKart home"><Logo alt="" /></Link>
          <Text as="h1" variant="app-title">Component preview</Text>
        </div>
        <nav aria-label="Component groups" className="mn-container flex gap-5 overflow-x-auto pb-3">
          {groups.map((g) => <a key={g} href={`#${slug(g)}`} className="whitespace-nowrap">{g}</a>)}
        </nav>
      </header>

      <main className="mn-container flex flex-col gap-12 py-8">
        <Group name="Foundations">
          <Demo name="Logo">
            <State label="Full, sm / md / lg"><div className="flex flex-wrap items-center gap-6"><Logo size="sm" /><Logo /><Logo size="lg" /></div></State>
            <State label="Mark only"><Logo variant="mark" size="lg" /></State>
          </Demo>
          <Demo name="Green ramp">
            {greens.map(([hex, name]) => (
              <div key={name} className="w-32"><div className="mb-2 h-12 rounded-card border border-line" style={{ background: hex }} /><Text as="p" variant="item-title">{hex}</Text><Text as="p" variant="caption">{name}</Text></div>
            ))}
          </Demo>
          <Demo name="Soft tints">
            {tints.map((t) => <div key={t} className="w-32"><div className={`mn-tint--${t} mb-2 h-12 rounded-card`} /><Text as="p" variant="caption">--tint-{t}</Text></div>)}
          </Demo>
          <Demo name="Text">
            <div className="flex flex-col gap-3">
              <Text as="p" variant="display">Display 48</Text>
              <Text as="p" variant="page-title">Page title 22</Text>
              <Text as="p" variant="section-title">Section title 16</Text>
              <Text variant="item-title">Item title 14</Text>
              <Text>Body 14: thick, mild curd set from toned milk.</Text>
              <Text variant="meta">Meta 14: 500 ml</Text>
              <Text variant="caption">Caption 12: 2 Dec 2026</Text>
              <Text variant="data-lg">₹1,450</Text>
            </div>
          </Demo>
          <Demo name="Card, Divider line, IconBox, Avatar">
            <State label="Card"><Card><div className="p-4">Plain surface</div></Card></State>
            <State label="Interactive"><Card interactive><div className="p-4">Hover me</div></Card></State>
            <State label="Selected"><Card selected><div className="p-4">Selected</div></Card></State>
            <State label="Divider"><hr className="w-32" /></State>
            <State label="IconBox"><div className="flex gap-2"><IconBox icon={Leaf} /><IconBox icon={Leaf} tone="primary" size="lg" /></div></State>
            <State label="Avatar"><div className="flex gap-2"><Avatar name="Kavya Nair" size="sm" /><Avatar name="Dev Malhotra" /><Avatar name="Meera Krishnan" size="lg" /></div></State>
          </Demo>
          <Demo name="Badge, Count, Chip">
            <State label="Badge tones"><div className="flex flex-wrap gap-2"><Badge>Neutral</Badge><Badge tone="primary">Primary</Badge><Badge tone="solid-primary">20% off</Badge><Badge tone="warning">Few left</Badge><Badge tone="danger">Error</Badge><Badge tone="solid">New</Badge></div></State>
            <State label="Count"><div className="flex gap-2"><Count>3</Count><Count tone="primary">12</Count></div></State>
            <State label="Chip: off, on, removable"><div className="flex flex-wrap gap-2"><Chip toggle>On offer</Chip><Chip toggle defaultActive>In stock</Chip><Chip onRemove={() => undefined} removeLabel="Remove brand filter">Morningfold</Chip></div></State>
          </Demo>
        </Group>

        <Group name="Empty states">
          <Demo name="EmptyState with Art">
            {emptyStates.map((s) => <State key={s.art} label={s.art} width={300}><EmptyState art={<Art name={s.art} />} title={s.title} text={s.text} actions={<Button variant="primary">{s.action}</Button>} /></State>)}
          </Demo>
        </Group>

        <Group name="Actions">
          <Demo name="Button">
            <State label="Variants"><div className="flex flex-wrap gap-2"><Button variant="primary">Primary</Button><Button>Secondary</Button><Button variant="soft">Soft</Button><Button variant="tint">Tint</Button><Button variant="ghost">Ghost</Button><Button variant="inverse">Inverse</Button><Button variant="link">Link</Button></div></State>
            <State label="Sizes"><div className="flex flex-wrap items-center gap-2"><Button variant="primary" size="sm">Small</Button><Button variant="primary">Medium</Button><Button variant="primary" size="lg">Large</Button><Button variant="primary" size="xl">Extra large</Button></div></State>
            <State label="Icon, loading, disabled"><div className="flex flex-wrap items-center gap-2"><Button variant="primary" icon={Plus}>Add</Button><Button iconOnly icon={Heart} aria-label="Save" /><Button variant="primary" loading>Saving</Button><Button variant="primary" disabled>Disabled</Button></div></State>
            <State label="ButtonLink"><ButtonLink as={Link} to="/" variant="primary">Go to home</ButtonLink></State>
            <State label="CloseButton"><CloseButton /></State>
          </Demo>
        </Group>

        <Group name="Form controls">
          <Demo name="Field, Input, SearchInput">
            <State label="Default" width={220}><Field label="Pincode" hint="6 digits"><Input placeholder="560038" /></Field></State>
            <State label="Error" width={220}><Field label="Pincode" error="Enter a 6-digit pincode"><Input defaultValue="5600" /></Field></State>
            <State label="Disabled" width={220}><Field label="Pincode" disabled><Input defaultValue="560038" /></Field></State>
            <State label="Search" width={220}><SearchInput aria-label="Search demo" placeholder="Search" /></State>
          </Demo>
          <Demo name="Checkbox, ChoiceCard, Slider, Rating">
            <State label="Checkbox"><div className="flex flex-col gap-2"><Checkbox label="On offer" /><Checkbox label="In stock" defaultChecked /><Checkbox label="Disabled" disabled /></div></State>
            <State label="ChoiceCard" width={240}><RadioGroup aria-label="Choice demo" defaultValue="a"><ChoiceCard value="a" icon={House} title="Home" description="Indiranagar, 560038" /><ChoiceCard value="b" icon={MapPin} title="Parents" description="Whitefield, 560066" /></RadioGroup></State>
            <State label="Slider" width={220}><Field label="Up to"><Slider min={0} max={300} step={10} defaultValue={180} format={(v) => `₹${v}`} /></Field></State>
            <State label="Rating, read only"><Rating readOnly value={4} /></State>
            <State label="Rating, editable"><Rating defaultValue={3} aria-label="Your rating" /></State>
          </Demo>
        </Group>

        <Group name="Navigation">
          <Demo name="Breadcrumb, MenuSelect, BottomNav">
            <State label="Breadcrumb"><Breadcrumb items={[{ label: 'Home', as: Link, to: '/' }, { label: 'Dairy & eggs', as: Link, to: '/category/dairy' }, { label: 'Toned milk' }]} /></State>
            <State label="MenuSelect">
              <MenuSelect
                aria-label="Sort by"
                value={sort}
                onChange={setSort}
                options={[{ value: 'popular', label: 'Most popular' }, { value: 'low', label: 'Price: low to high' }, { value: 'high', label: 'Price: high to low' }, { value: 'off', label: 'Biggest discount' }]}
                trigger={(s) => <Button iconEnd={ChevronDown}>Sort: {s?.label}</Button>}
              />
            </State>
            <State label="BottomNav" width={343}><BottomNav aria-label="Bottom navigation demo" value={tab} onChange={setTab} items={[{ value: 'home', label: 'Home', icon: House }, { value: 'categories', label: 'Categories', icon: Grid2x2 }, { value: 'search', label: 'Search', icon: Search }, { value: 'cart', label: 'Cart', icon: ShoppingCart, badge: 3 }]} /></State>
          </Demo>
          <Demo name="Accordion">
            <State label="Closed and open" wide><AccordionGroup><Accordion title="Storage and shelf life" defaultOpen>Keep refrigerated below 5°C. Best within 2 days.</Accordion><Accordion title="Returns">Hand a wrong item back at the door.</Accordion></AccordionGroup></State>
          </Demo>
        </Group>

        <Group name="Feedback">
          <Demo name="Alert, Toast, Progress, Skeleton">
            <State label="Alert" width={360}><Alert tone="warning" title="ZapKart HSR Layout is closed" text="You can order from 6 am." /></State>
            <State label="Toast"><Button onClick={() => toast({ title: 'Paneer removed', text: 'Not sold at this store.', action: 'Undo' })}>Show toast</Button></State>
            <State label="Progress" width={200}><div className="flex flex-col gap-3"><Progress value={20} label="20%" /><Progress value={70} label="70%" /><Progress value={100} label="100%" /></div></State>
            <State label="Skeleton" width={200}><div className="flex flex-col gap-2"><Skeleton height={64} /><Skeleton width="60%" /></div></State>
          </Demo>
          <Demo name="EmptyState">
            <State label="Without a drawing"><EmptyState title="No reviews yet" text="Be the first to write one after your order arrives." /></State>
          </Demo>
          <Demo name="DescriptionList, Testimonial">
            <State label="DescriptionList" width={320}><DescriptionList items={get('milk').facts} /></State>
            <State label="Testimonial" width={360}><Testimonial {...testimonials[0]} /></State>
          </Demo>
        </Group>

        <Group name="Overlays">
          <Demo name="Modal, Drawer, Sheet">
            <Button onClick={() => setModal(true)}>Open modal</Button>
            <Button onClick={() => setDrawer(true)}>Open drawer</Button>
            <Button onClick={() => setSheet(true)}>Open sheet</Button>
          </Demo>
        </Group>

        <Group name="Header and search">
          <Demo name="StoreHeader with CategoryNav">
            <State label="Default" wide>
              <StoreHeader
                style={{ position: 'relative', zIndex: 1 }}
                linkAs={Link}
                location={<LocationButton label="Home" address="Indiranagar" etaMinutes={9} onClick={() => setPicker(true)} />}
                search={<SearchBar suggest={(q) => (q ? typed : untouched)} onPick={() => undefined} onSubmit={() => undefined} />}
                account={<AccountButton onLogIn={() => setAccountMode('login')} onLogOut={() => undefined} />}
                cart={<CartButton count={3} total={248} />}
                nav={<CategoryNav aria-label="Categories demo" categories={categories} linkAs={NavLink} hrefFor={(c) => `/category/${c.id}`} />}
              />
            </State>
          </Demo>
          <Demo name="AccountButton, AccountDialog">
            <State label="Logged out (opens the dialog)"><AccountButton onLogIn={() => setAccountMode('login')} onLogOut={() => undefined} /></State>
            <State label="Logged in"><AccountButton user={{ firstName: 'Ananya', lastName: 'Rao', phone: '9876543210' }} links={menuLinks(sampleAccount)} onLogIn={() => setAccountMode('login')} onLogOut={() => undefined} /></State>
          </Demo>
          <Demo name="LocationButton, CartButton">
            <State label="Open store" width={220}><LocationButton label="Home" address="12th Main, Indiranagar" etaMinutes={9} /></State>
            <State label="Closed store" width={220}><LocationButton label="560102" address="HSR Layout" etaMinutes={11} closedNote="Opens 6 am" /></State>
            <State label="Empty cart"><CartButton count={0} total={0} /></State>
            <State label="With items"><CartButton count={12} total={1248} /></State>
          </Demo>
          <Demo name="SearchSuggestions">
            <State label="Before typing" width={320}><SearchSuggestions id="demo-a" className="mn-searchpop--inline" groups={untouched} onPick={() => undefined} /></State>
            <State label="Typing, first result highlighted" width={320}><SearchSuggestions id="demo-b" className="mn-searchpop--inline" groups={typed} activeId="demo-b-products-milk" onPick={() => undefined} /></State>
            <State label="No match" width={320}><SearchSuggestions id="demo-c" className="mn-searchpop--inline" groups={[]} emptyText="Nothing matches “quinoa”. Try a shorter word." onPick={() => undefined} /></State>
          </Demo>
        </Group>

        <Group name="Product">
          <Demo name="ProductCard">
            <State label="Default" width={184}><CardDemo id="tea" /></State>
            <State label="In cart" width={184}><CardDemo id="milk" start={2} /></State>
            <State label="Few left" width={184}><CardDemo id="coriander" /></State>
            <State label="At the limit" width={184}><CardDemo id="apple" start={4} /></State>
            <State label="Sold out" width={184}><CardDemo id="makhana" /></State>
            <State label="No photo yet" width={184}><CardDemo id="butter" /></State>
            <State label="No discount, non-veg" width={184}><CardDemo id="eggs" pack={{ mrp: 54 }} /></State>
            <State label="Narrow (phone row)" width={144}><CardDemo id="bread" start={1} /></State>
          </Demo>
          <Demo name="AddToCart">
            <State label="Add"><AddDemo start={0} max={10} /></State>
            <State label="In cart"><AddDemo start={2} max={10} /></State>
            <State label="At the limit"><AddDemo start={3} max={3} /></State>
            <State label="Sold out"><AddDemo start={0} max={0} /></State>
            <State label="Large"><AddDemo start={0} max={10} size="lg" label="Add to cart" /></State>
            <State label="Large, in cart"><AddDemo start={1} max={10} size="lg" /></State>
          </Demo>
          <Demo name="Price, DeliveryTime, VegMark, RatingLine">
            <State label="With discount"><Price price={142} mrp={165} /></State>
            <State label="No discount"><Price price={28} mrp={28} /></State>
            <State label="Large"><Price price={515} mrp={610} size="lg" showDiscount /></State>
            <State label="DeliveryTime"><div className="flex flex-col gap-1"><DeliveryTime minutes={9} /><DeliveryTime minutes={9} prefix="Delivery in" /></div></State>
            <State label="VegMark"><div className="flex flex-col gap-1"><VegMark diet="veg" withLabel /><VegMark diet="non-veg" withLabel /></div></State>
            <State label="RatingLine"><RatingLine rating={4.6} count={5120} /></State>
          </Demo>
          <Demo name="ProductImage">
            <State label="Photo" width={120}><ProductImage src={get('banana').image} alt="Bananas" tint="mint" fallbackIcon={Leaf} /></State>
            <State label="No photo" width={120}><ProductImage alt="Shampoo" tint="lilac" fallbackIcon={categories[9].icon} /></State>
            <State label="Sold out" width={120}><ProductImage src={get('bread').image} alt="Brown bread" tint="butter" fallbackIcon={Leaf} dimmed /></State>
          </Demo>
          <Demo name="SectionHeader and ProductRow">
            <State label="SectionHeader" wide><SectionHeader title="Fresh today" text="Restocked every morning" linkAs={Link} to="/category/produce" /></State>
            <State label="ProductRow" wide><ProductRow title="Snacks and munchies">{['chips', 'bhujia', 'noodles', 'soda', 'cookies', 'chocolate', 'peanuts', 'tea'].map((id) => <CardDemo key={id} id={id} />)}</ProductRow></State>
          </Demo>
          <Demo name="ProductGrid">
            <State label="Loaded" wide><ProductGrid>{['tomato', 'onion', 'potato', 'banana'].map((id) => <CardDemo key={id} id={id} />)}</ProductGrid></State>
            <State label="Loading" wide><ProductGrid loading>{[]}</ProductGrid></State>
          </Demo>
        </Group>

        <Group name="Home">
          <Demo name="HeroCarousel"><State label="Three slides, auto-play with pause" wide><HeroCarousel slides={heroSlides(stores[0])} linkAs={Link} interval={0} /></State></Demo>
          <Demo name="BestSellerWheel"><State label="Drag, tap a side product, or use the arrows" wide><WheelDemo /></State></Demo>
          <Demo name="BudgetShelf"><State label="Drag the price, or use the arrow keys" wide><BudgetShelf {...budget} products={budgetProducts} linkAs={Link} to={(limit) => `/search?under=${limit}`} renderCard={(p) => <ShopProductCard key={p.id} product={p} />} /></State></Demo>
          <Demo name="CategoryTile"><State label="In the Home grid" wide><ul className="mn-cattiles">{categories.map((c) => <li key={c.id}><CategoryTile category={c} linkAs={Link} to={`/category/${c.id}`} fromPrice={lowestPrice(c.id)} /></li>)}</ul></State></Demo>
          <Demo name="OfferCard"><State label="Large, wide and small" wide><OfferGrid>{offers.map(({ id, ...o }) => <OfferCard key={id} {...o} linkAs={Link} />)}</OfferGrid></State></Demo>
          <Demo name="StoryBanner"><State label="Default" wide><StoryBanner title="From the field to your kitchen" text="Our stores restock fruit and vegetables every morning." cta="See today’s produce" linkAs={Link} to="/category/produce" image="images/banners/story-farm.webp" alt="Crates of vegetables beside a field" /></State></Demo>
          <Demo name="Faq"><State label="One answer open at a time" wide><Faq title="Common questions" items={faqs({ etaMinutes: 9 })} /></State></Demo>
          <Demo name="TrustStrip"><State label="Default" wide><TrustStrip points={[{ icon: Zap, title: 'About 9 minutes to you', text: 'Packed at a store close to your home.' }, { icon: Leaf, title: 'Fresh or refunded', text: 'Report it and get the money back.' }, { icon: BadgeIndianRupee, title: 'Never above MRP', text: 'At or below the printed price.' }]} /></State></Demo>
        </Group>

        <Group name="Cart and location">
          <Demo name="CartDrawer">
            <State label="With items (try the steppers)" width={460}><CartDrawer inline bill={bill} store={stores[0]} destination="Home" freeDeliveryFrom={billRules.freeDeliveryFrom} deliveryFee={billRules.deliveryFee} suggestions={bill.toFreeDelivery > 0 ? [<CartItem key="idea" line={line('bread', 0)} tint="butter" fallbackIcon={Leaf} max={10} onQuantityChange={() => undefined} />] : []} onCheckout={() => undefined}>{items}</CartDrawer></State>
            <State label="Empty" width={460}><CartDrawer inline bill={computeBill([], billRules)} store={stores[0]} destination="Home" freeDeliveryFrom={billRules.freeDeliveryFrom} deliveryFee={billRules.deliveryFee} onCheckout={() => undefined} onBrowse={() => undefined}>{[]}</CartDrawer></State>
            <State label="Store closed" width={460}><CartDrawer inline bill={smallBill} store={stores[2]} destination="560102" freeDeliveryFrom={billRules.freeDeliveryFrom} deliveryFee={billRules.deliveryFee} onCheckout={() => undefined}>{[<CartItem key="b" line={line('bread', 1)} tint="butter" fallbackIcon={Leaf} max={10} onQuantityChange={() => undefined} />, <CartItem key="c" line={line('curd', 1)} tint="sky" fallbackIcon={Leaf} max={10} onQuantityChange={() => undefined} />]}</CartDrawer></State>
          </Demo>
          <Demo name="FreeDeliveryProgress, BillSummary">
            <State label="Not yet" width={300}><FreeDeliveryProgress itemTotal={82} goal={199} /></State>
            <State label="Reached" width={300}><FreeDeliveryProgress itemTotal={248} goal={199} /></State>
            <State label="Bill with delivery fee" width={300}><BillSummary bill={smallBill} deliveryFee={25} /></State>
            <State label="Bill with free delivery" width={300}><BillSummary bill={computeBill([line('atta', 1)], billRules)} deliveryFee={25} /></State>
          </Demo>
          <Demo name="CheckoutHeader"><State label="Default" wide><CheckoutHeader linkAs={Link} onBack={() => undefined} /></State></Demo>
          <Demo name="PaymentWays">
            <State label="Default" width={400}><PayDemo /></State>
            <State label="Cash turned off" width={400}><PayDemo cashOff="Only for orders up to ₹2,000" /></State>
          </Demo>
          <Demo name="CheckoutItem, ArrivalBanner and CheckoutFact">
            <State label="Product" width={400}><ul className="mn-checkout-items"><CheckoutItem line={line('milk', 2)} tint="sky" fallbackIcon={House} /></ul></State>
            <State label="Delivery promise" width={520}><ArrivalBanner minutes={9} from="ZapKart Indiranagar" timeOf={timeOf} /></State>
            <State label="Address" width={400}><CheckoutFact icon={House} title="Home"><span>{addresses[0].line}</span></CheckoutFact></State>
          </Demo>
          <Demo name="PlacedMark"><State label="Plays once"><PlacedMark /></State></Demo>
          <Demo name="CouponRow">
            <State label="Try FRESH10, or a code that fails" width={400}><CouponDemo /></State>
            <State label="In use" width={400}><CouponDemo start="FRESH10" /></State>
            <State label="Stopped working" width={400}><CouponDemo start="SAVE30" /></State>
          </Demo>
          <Demo name="MobileCartBar"><State label="Phones only" width={343}><MobileCartBar inline count={3} total={154} note="₹45 more for free delivery" onOpen={() => undefined} /></State></Demo>
          <Demo name="LocationPicker, PlaceOption, AddressForm">
            <State label="Try Parents, Work, or search 560102"><Button onClick={() => setPicker(true)}>Deliver to {location.label}</Button></State>
            <State label="Delivering here" width={440}><PlaceOption place={addresses[0]} store={storeFor(addresses[0].pincode)} current onPick={() => undefined} /></State>
            <State label="Another address" width={440}><PlaceOption place={addresses[1]} store={storeFor(addresses[1].pincode)} onPick={() => undefined} /></State>
            <State label="Not in our area" width={440}><PlaceOption place={addresses[2]} onPick={() => undefined} /></State>
            <State label="New address" width={440}><AddressForm area={places[0]} street="12th Main" onBack={() => undefined} onSave={() => undefined} /></State>
          </Demo>
          <Demo name="ProductFilters">
            <State label="Sidebar" width={240}><ProductFilters {...filterProps} /></State>
            <State label="Sheet" width={343}><ProductFilters {...filterProps} layout="sheet" inline onClose={() => undefined} /></State>
            <State label="Trigger on phones"><Button icon={SlidersHorizontal}>Filters<Count tone="primary">2</Count></Button></State>
          </Demo>
        </Group>

        <Group name="Account">
          <Demo name="AccountLayout, AccountPage, SettingRow">
            <State label="Menu and page" wide>
              <AccountLayout links={accountLinks(sampleAccount)} linkAs={NavLink} onLogOut={() => undefined} style={{ minHeight: 0, padding: 0 }}>
                <AccountPage title="Profile" linkAs={Link}>
                  <div className="mn-rows">
                    <SettingRow label="Name" value="Sneha Patil" action={<Button>Edit</Button>} />
                    <Switch size="lg" className="mn-setting" label="Offer messages" description="Order updates are always on." defaultChecked />
                  </div>
                </AccountPage>
              </AccountLayout>
            </State>
            <State label="Menu on phones" width={343}><AccountLinkList links={accountLinks(sampleAccount)} linkAs={Link} onLogOut={() => undefined} /></State>
          </Demo>
          <Demo name="AddressRow">
            <State label="Default and current, work, not served" width={520}>
              <ul className="mn-rows">
                {addresses.map((a, i) => <AddressRow key={a.id} address={a} isDefault={i === 0} current={i === 0} notServed={i === 2} onEdit={() => undefined} onDefault={() => undefined} onDelete={() => setConfirm(true)} />)}
              </ul>
            </State>
          </Demo>
          <Demo name="OrderRow">
            <State label="On the way, delivered, many products" width={520}>
              <ul className="mn-rows">
                <OrderRow id="ZK-48334" to="/account/orders/ZK-48334" linkAs={Link} status={{ label: 'On the way', tone: 'primary' }} note={{ label: 'Running late', tone: 'warning' }} meta="Today, 11:20 am · 3 items" total={311} photos={orderPhotos(3)} action={<Button variant="primary">Track</Button>} />
                <OrderRow id="ZK-48328" to="/account/orders/ZK-48328" linkAs={Link} status={{ label: 'Delivered', tone: 'success' }} meta="Today, 10:51 am · 7 items" total={1328} photos={orderPhotos(6)} action={<Button>Order again</Button>} />
              </ul>
            </State>
            <State label="Loading" width={343}><RowsLoading rows={2} photos /></State>
          </Demo>
          <Demo name="OrderSteps"><State label="On the way" width={480}><OrderSteps current={3} steps={[{ label: 'Placed', time: '11:20 am' }, { label: 'Accepted', time: '11:21 am' }, { label: 'Packed', time: '11:24 am' }, { label: 'On the way', time: '11:25 am' }, { label: 'Delivered' }]} /></State></Demo>
          <Demo name="RequestRow, FixRow">
            <State label="Support requests" width={480}>
              <ul className="mn-rows">
                <RequestRow to="/account/requests/TK-1020" linkAs={Link} icon={Leaf} title="Damaged or not fresh" meta="Order ZK-48328 · Today, 11:09 am" status={{ label: 'In progress', tone: 'primary' }} />
                <RequestRow to="/account/requests/TK-1021" linkAs={Link} icon={Leaf} title="Wrong item" meta="Order ZK-46825 · 13 Dec, 10:00 am" status={{ label: 'Solved', tone: 'success' }} />
              </ul>
            </State>
            <State label="Refund" width={343}><div className="mn-rows"><FixRow title="Refund of ₹142" badge={{ label: 'Refunded', tone: 'success' }} text="Assam tea. Sent to your UPI account, 13 Dec, 10:32 am." /></div></State>
          </Demo>
          <Demo name="NameFields, CodeForm, ConfirmDialog">
            <State label="With an error" width={360}><NameFields first={names.first} last={names.last} errors={{ last: 'A name can’t have numbers' }} onChange={(n) => setNames((prev) => ({ ...prev, ...n }))} /></State>
            <State label="Code (000000 is wrong)" width={360}><CodeForm autoFocus={false} action="Save" backLabel="Change number" onBack={() => undefined} onDone={() => toast({ title: 'Saved' })} /></State>
            <State label="Before something is lost"><Button onClick={() => setConfirm(true)}>Delete address</Button></State>
          </Demo>
        </Group>

        <Group name="Product page">
          <Demo name="ProductGallery">
            <State label="Several photos" width={320}><ProductGallery name="Toned milk" images={[get('milk').image ?? '', get('curd').image ?? '', get('paneer').image ?? '']} tint="sky" fallbackIcon={Leaf} /></State>
            <State label="One photo" width={240}><ProductGallery name="Assam tea" images={[get('tea').image ?? '']} tint="lilac" fallbackIcon={Leaf} /></State>
          </Demo>
          <Demo name="PackSizeSelector"><State label="Selected, available, sold out" wide><PackSizeSelector packs={get('milk').packs.map((p, i) => (i === 2 ? { ...p, stock: 0 } : p))} value={pack} onChange={setPack} /></State></Demo>
          <Demo name="ReviewSummary, ReviewCard">
            <State label="Summary" width={340}><ReviewSummary rating={4.6} count={5120} spread={[68, 20, 7, 3, 2]} /></State>
            <State label="Review" width={340}><ReviewCard review={{ id: 'r1', productId: 'milk', name: 'Kavya N.', rating: 5, date: '2 Dec 2026', title: 'Always cold when it arrives', text: 'Packets never leak and the date is always fresh.' }} /></State>
          </Demo>
          <Demo name="StickyBuyBar"><State label="Phones only" width={343}><StickyBuyBar inline pack={get('milk').packs[0]} action={<AddDemo start={0} max={10} size="lg" label="Add to cart" />} /></State></Demo>
        </Group>

        <Group name="Footer">
          <Demo name="StoreFooter"><State label="Default" wide><StoreFooter linkAs={Link} tagline="Groceries from a store near you." note="Design prototype with sample data." columns={[{ title: 'Shop', links: [{ label: 'Dairy & eggs', to: '/category/dairy' }] }, { title: 'Help', links: [{ label: 'Contact us', to: '/help/contact' }] }]} /></State></Demo>
        </Group>
      </main>

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => undefined} icon={Trash2} title="Delete Home?" text="18, 4th Cross, HAL 2nd Stage" confirm="Delete address" />
      <Modal open={modal} onClose={() => setModal(false)} title="Remove this item?" description="You can add it again later." icon={<IconBox icon={Trash2} tone="danger" size="lg" />} size="sm" footer={<><Button onClick={() => setModal(false)}>Keep</Button><Button variant="primary" onClick={() => setModal(false)}>Remove</Button></>} />
      <Drawer open={drawer} onClose={() => setDrawer(false)} title="Drawer"><Text>Slides in from the right.</Text></Drawer>
      <Sheet open={sheet} onClose={() => setSheet(false)} label="Sheet" title="Sheet"><Text>Slides up from the bottom.</Text></Sheet>
      <AccountDialog mode={accountMode} onModeChange={setAccountMode} onClose={() => setAccountMode(undefined)} onDone={() => undefined} />
      <LocationPicker open={picker} onClose={() => setPicker(false)} addresses={saved} onSave={(a) => setSaved((prev) => [...prev, a])} search={searchPlaces} tools={mapTools} current={location} storeFor={storeFor} missingAt={(s) => lines.map((l) => l.product).filter((p) => s.unavailable.includes(p.id))} onChange={(l) => setLocation(l)} />
    </div>
  );
}
