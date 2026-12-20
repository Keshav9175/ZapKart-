import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, Check, Zap } from 'lucide-react';
import { getProductContent, type ProductContent } from '@/api/catalog';
import { categories, findCategory, findProduct, products, ratingSpread, reviews } from '@/data/shop';
import { ShopProductCard } from '@/layout/ShopProductCard';
import { useShop } from '@/state/shop-context';
import {
  AddToCart, Art, Breadcrumb, Button, ButtonLink, defaultPack, DescriptionList, EmptyState, isSoldOut, PackSizeSelector, Price, ProductGallery, ProductRow,
  RatingLine, ReviewCard, ReviewSummary, SectionHeader, Skeleton, StickyBuyBar, unitPrice, VegMark, type Product,
} from '@/zapkart';

/** Stock at or below this number shows "Only n left". */
const LOW_STOCK = 5;

/** Same sub-category first, then the same aisle, then what people like most elsewhere. Sold-out products go last. */
function similarTo(product: Product, inStore: (p: Product) => Product) {
  const closeness = (p: Product) => (p.subcategory === product.subcategory ? 2 : p.categoryId === product.categoryId ? 1 : 0);
  return products
    .filter((p) => p.id !== product.id)
    .sort((a, b) => Number(isSoldOut(inStore(a))) - Number(isSoldOut(inStore(b))) || closeness(b) - closeness(a) || b.ratingCount - a.ratingCount)
    .slice(0, 10);
}

export function ProductPage() {
  const product = findProduct(useParams().id ?? '');
  if (!product) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="no-results" />} title="We can’t find this product" text="It may have been removed. Try searching for it." actions={<ButtonLink as={Link} to="/" variant="primary" size="lg">Back to home</ButtonLink>} />
      </div>
    );
  }
  // A new product starts again with its own pack size
  return <ProductView key={product.id} product={product} />;
}

function ProductView({ product: base }: { product: Product }) {
  const { inStore, limitOf, location, openCart, openLocation, quantityOf, setQuantity, store } = useShop();
  const product = inStore(base);
  const category = findCategory(product.categoryId) ?? categories[0];
  const [packId, setPackId] = useState(defaultPack(product).id);
  const pack = product.packs.find((p) => p.id === packId) ?? product.packs[0];
  const quantity = quantityOf(product.id, pack.id);
  const gone = isSoldOut(product);
  const written = reviews.filter((r) => r.productId === product.id);
  const add = (block?: boolean) => <AddToCart name={product.name} quantity={quantity} max={limitOf(pack)} onChange={(n) => setQuantity(base, pack, n)} size="lg" label="Add to cart" block={block} />;

  return (
    <div className="mn-container flex flex-col gap-(--section-gap) pb-28 pt-4 md:pb-16">
      <title>{`${product.name} | ZapKart`}</title>
      <article data-fly-source className="mn-pdp">
        <Breadcrumb className="mn-pdp-path" items={[{ label: 'Home', as: Link, to: '/' }, { label: category.name, as: Link, to: `/category/${category.id}` }, { label: product.name }]} />

        <ProductGallery name={product.name} images={product.image ? [product.image] : []} tint={category.tint} fallbackIcon={category.icon} data-fly-photo className="mn-pdp-photo" />

        <div className="mn-pdp-buy">
          <header>
            {product.brand && <p className="mn-pdp-brand">{product.brand}</p>}
            <h1>{product.name}</h1>
            <div className="mn-pdp-meta">
              {product.diet && <VegMark diet={product.diet} withLabel />}
              {written.length > 0 ? <a href="#reviews" className="mn-plain-link"><RatingLine rating={product.rating} count={product.ratingCount} /></a> : <RatingLine rating={product.rating} count={product.ratingCount} />}
            </div>
          </header>

          <div className="mn-pdp-price">
            <Price size="lg" price={pack.price} mrp={pack.mrp} showDiscount />
            <p>{pack.label} · {unitPrice(pack)}</p>
          </div>

          {product.packs.length > 1 && <PackSizeSelector packs={product.packs} value={pack.id} onChange={setPackId} />}

          <div className="mn-pdp-action">
            {add()}
            {quantity > 0 && <Button size="lg" iconEnd={ArrowRight} onClick={openCart}>View cart</Button>}
            {!gone && pack.stock > 0 && pack.stock <= LOW_STOCK && quantity === 0 && <span className="mn-product-low">Only {pack.stock} left</span>}
          </div>

          <p className={`mn-pdp-eta${gone || !store.open ? ' is-off' : ''}`}>
            <Zap aria-hidden />
            <span>{gone ? `Not available in ${location.label} today` : store.open ? <><strong>{store.etaMinutes} min</strong> to {location.label}</> : `${store.name} opens at ${store.opensAt}`}</span>
            <button type="button" onClick={openLocation}>Change</button>
          </p>

          <section className="mn-pdp-about" aria-labelledby="about">
            <h2 id="about">About this product</h2>
            <ProductAbout slug={product.id} />
          </section>
        </div>

        <StickyBuyBar pack={pack} action={add()} />
      </article>

      <ProductRow title="You may also like" linkAs={Link} to={`/category/${category.id}`}>
        {similarTo(product, inStore).map((p) => <ShopProductCard key={p.id} product={p} />)}
      </ProductRow>

      {written.length > 0 && (
        <section id="reviews" aria-labelledby="reviews-title" className="mn-pdp-reviews">
          <SectionHeader title="Ratings and reviews" headingId="reviews-title" />
          <div>
            <ReviewSummary rating={product.rating} count={product.ratingCount} spread={ratingSpread(product.rating)} />
            <div>{written.map((r) => <ReviewCard key={r.id} review={r} />)}</div>
          </div>
        </section>
      )}
    </div>
  );
}

/** "About this product". Its text is in MongoDB, so it is loaded only when the page opens. */
function ProductAbout({ slug }: { slug: string }) {
  const [content, setContent] = useState<ProductContent>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // If the shopper leaves before the answer comes, ignore it (the page is gone).
    let active = true;
    getProductContent(slug).then(
      (answer) => active && setContent(answer),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [slug]);

  if (failed) return <p>We couldn’t load the details. Refresh the page to try again.</p>;
  if (!content) return <><Skeleton height={16} /><Skeleton height={16} width="70%" /></>;
  return (
    <>
      {content.description && <p>{content.description}</p>}
      {content.highlights.length > 0 && <ul>{content.highlights.map((h) => <li key={h}><Check aria-hidden />{h}</li>)}</ul>}
      {content.facts.length > 0 && <DescriptionList items={content.facts} />}
    </>
  );
}
