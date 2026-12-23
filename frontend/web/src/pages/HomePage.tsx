import { Link } from 'react-router';
import { bestSellers, budget, budgetProducts, categories, faqs, heroSlides, lowestPrice, offers, shelves, type ShelfData } from '@/data/shop';
import { ShopProductCard } from '@/layout/ShopProductCard';
import { useShop } from '@/state/shop-context';
import { Alert, BestSellerWheel, BudgetShelf, Button, CategoryTile, closedText, closedTitle, defaultPack, Faq, HeroCarousel, isSoldOut, OfferCard, OfferGrid, ProductRow, SectionHeader, StoryBanner } from '@/zapkart';

function Shelf({ shelf }: { shelf: ShelfData }) {
  const { inStore } = useShop();
  // Sold-out products go to the end of the row.
  const items = [...shelf.products].sort((a, b) => Number(isSoldOut(inStore(a))) - Number(isSoldOut(inStore(b))));
  if (!items.length) return null;
  return (
    <ProductRow title={shelf.title} text={shelf.text} linkAs={Link} to={shelf.to}>
      {items.map((p) => <ShopProductCard key={p.id} product={p} />)}
    </ProductRow>
  );
}

export function HomePage() {
  const { store, openLocation, inStore, limitOf, quantityOf, setQuantity } = useShop();
  const [essentials, fresh, snacks] = shelves;
  return (
    <div className="mn-container flex flex-col gap-(--section-gap) pb-16 pt-4 md:pt-6">
      <h1 className="sr-only">ZapKart: groceries delivered in minutes</h1>

      <div className="flex flex-col gap-4">
        {!store.open && (
          <Alert
            tone="warning"
            title={closedTitle(store)}
            text={closedText(store)}
            actions={<Button size="sm" onClick={openLocation}>Change location</Button>}
          />
        )}
        <HeroCarousel slides={heroSlides(store)} linkAs={Link} />
      </div>

      <section aria-labelledby="home-categories">
        <SectionHeader title="Shop by category" headingId="home-categories" />
        <ul className="mn-cattiles">
          {categories.map((c) => (
            <li key={c.id}><CategoryTile category={c} linkAs={Link} to={`/category/${c.id}`} fromPrice={lowestPrice(c.id)} /></li>
          ))}
        </ul>
      </section>

      <Shelf shelf={essentials} />

      <BestSellerWheel
       
        title="Most ordered near you"
        text="Drag to see the favourite from every aisle."
        pattern="images/patterns/groceries.svg"
        items={bestSellers(inStore).map((b) => ({ ...b, pack: defaultPack(b.product) }))}
        linkAs={Link}
        productTo={(p) => `/product/${p.id}`}
        categoryTo={(c) => `/category/${c.id}`}
        quantityOf={({ product, pack }) => quantityOf(product.id, pack.id)}
        maxOf={({ pack }) => limitOf(pack)}
        onQuantityChange={({ product, pack }, n) => setQuantity(product, pack, n)}
      />

      {offers.length > 0 && (
        <section aria-labelledby="home-offers">
          <SectionHeader title="This week’s offers" headingId="home-offers" />
          <OfferGrid>
            {offers.map(({ id, ...offer }) => <OfferCard key={id} {...offer} linkAs={Link} />)}
          </OfferGrid>
        </section>
      )}

      <Shelf shelf={fresh} />

      <StoryBanner
        title="From the field to your kitchen"
        text="Our stores restock fruit and vegetables every morning. If something isn’t fresh when it reaches you, tell us and we’ll refund it."
        cta="See today’s produce"
        linkAs={Link}
        to="/category/produce"
        image="images/banners/story-farm.webp"
        alt="Crates of spinach, tomatoes and carrots at the edge of a vegetable field"
      />

      <Shelf shelf={snacks} />

      <BudgetShelf
       
        {...budget}
        products={budgetProducts.map(inStore)}
        linkAs={Link}
        to={(limit) => `/search?under=${limit}`}
        renderCard={(p) => <ShopProductCard key={p.id} product={p} />}
      />

      <Faq title="Common questions" items={faqs(store)} />
    </div>
  );
}
