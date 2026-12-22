import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { SlidersHorizontal } from 'lucide-react';
import { useShop } from '@/state/shop-context';
import { Art, Button, Count, defaultPack, discountPercent, EmptyState, isSoldOut, plural, ProductFilters, ProductGrid, Select, type FilterValue, type Product } from '@/zapkart';
import { ShopProductCard } from './ShopProductCard';

const sorts = [
  { value: 'best', label: 'Best match' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'discount', label: 'Biggest discount' },
];
/** The address-bar names of the filters. Kept there so Back and a shared link show the same list. */
const FILTERS = ['brand', 'under', 'offer', 'stock', 'veg'];

const priceOf = (p: Product) => defaultPack(p).price;
const offOf = (p: Product) => discountPercent(defaultPack(p).price, defaultPack(p).mrp);

interface ProductListingProps {
  /** Already in "best match" order. */
  products: Product[];
  /** Above the list, like the shelf buttons of a category. */
  children?: ReactNode;
}

/** Products with sorting and filters: the body of the category and search pages. */
export function ProductListing({ products, children }: ProductListingProps) {
  const { inStore } = useShop();
  const [params, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(false);

  const items = products.map(inStore); // this store's stock
  const brands = [...new Set(items.flatMap((p) => (p.brand ? [p.brand] : [])))].sort();
  const priceLimit = Math.max(10, Math.ceil(Math.max(0, ...items.map(priceOf)) / 10) * 10);

  const under = Number(params.get('under'));
  const saved: FilterValue = {
    brands: params.getAll('brand').filter((b) => brands.includes(b)),
    maxPrice: params.has('under') && under >= 0 ? Math.min(under, priceLimit) : priceLimit,
    onOffer: params.has('offer'),
    inStock: params.has('stock'),
    vegOnly: params.has('veg'),
  };
  // While the price is being dragged it is kept here. The address bar gets it when the thumb rests:
  // browsers refuse hundreds of address changes in a few seconds.
  const [dragged, setDragged] = useState<number>();
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const filters = { ...saved, maxPrice: Math.min(dragged ?? saved.maxPrice, priceLimit) };
  const sort = sorts.find((s) => s.value === params.get('sort'))?.value ?? 'best';

  const update = (change: (next: URLSearchParams) => void) =>
    setParams((prev) => { const next = new URLSearchParams(prev); change(next); return next; }, { replace: true, preventScrollReset: true });
  const write = (f: FilterValue) => {
    window.clearTimeout(timer.current);
    setDragged(undefined);
    update((next) => {
      FILTERS.forEach((name) => next.delete(name));
      f.brands.forEach((b) => next.append('brand', b));
      if (f.maxPrice < priceLimit) next.set('under', String(f.maxPrice));
      if (f.onOffer) next.set('offer', '1');
      if (f.inStock) next.set('stock', '1');
      if (f.vegOnly) next.set('veg', '1');
    });
  };
  const change = (f: FilterValue) => {
    if (f.maxPrice === filters.maxPrice) return write(f);
    setDragged(f.maxPrice);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => write(f), 250);
  };
  const clear = () => write({ brands: [], maxPrice: priceLimit, onOffer: false, inStock: false, vegOnly: false });

  const active = filters.brands.length + Number(filters.maxPrice < priceLimit) + Number(filters.onOffer) + Number(filters.inStock) + Number(filters.vegOnly);
  const found = items
    .filter((p) =>
      (!filters.brands.length || (p.brand && filters.brands.includes(p.brand)))
      && (filters.maxPrice >= priceLimit || priceOf(p) <= filters.maxPrice)
      && (!filters.onOffer || offOf(p) > 0)
      && (!filters.inStock || !isSoldOut(p))
      && (!filters.vegOnly || p.diet !== 'non-veg'))
    // Sold-out products always go last. The same place keeps the "best match" order.
    .sort((a, b) => Number(isSoldOut(a)) - Number(isSoldOut(b))
      || (sort === 'price-low' ? priceOf(a) - priceOf(b) : sort === 'price-high' ? priceOf(b) - priceOf(a) : sort === 'discount' ? offOf(b) - offOf(a) : 0));

  const panel = { value: filters, onChange: change, brands, priceLimit, resultCount: found.length, onClear: clear };
  return (
    <div className="zk-listing">
      <aside className="zk-listing-side"><ProductFilters {...panel} /></aside>
      <div className="zk-listing-main">
        {children}
        <div className="zk-listing-bar">
          <p aria-live="polite">{plural(found.length, 'product')}</p>
          <Button className="zk-listing-trigger" icon={SlidersHorizontal} onClick={() => setSheet(true)}>Filters{active > 0 && <Count tone="primary">{active}</Count>}</Button>
          <Select aria-label="Sort by" options={sorts} value={sort} onChange={(v) => update((next) => { if (v === 'best') next.delete('sort'); else next.set('sort', v); })} />
        </div>
        {found.length > 0
          ? <ProductGrid narrow>{found.map((p) => <ShopProductCard key={p.id} product={p} />)}</ProductGrid>
          : <EmptyState art={<Art name="no-results" />} title="Nothing matches these filters" text="Take one off to see more products." actions={<Button variant="primary" size="lg" onClick={clear}>Clear filters</Button>} />}
      </div>
      <ProductFilters {...panel} layout="sheet" open={sheet} onClose={() => setSheet(false)} />
    </div>
  );
}
