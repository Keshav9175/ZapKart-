import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { categories, lowestPrice, products, searchProducts } from '@/data/shop';
import { ProductListing } from '@/layout/ProductListing';
import { rememberSearch } from '@/state/recent-searches';
import { Art, CategoryTile, EmptyState, rupees, SectionHeader } from '@/zapkart';

/** /search?q=milk. Without words it lists everything, which is what the budget shelf links to (/search?under=99). */
export function SearchPage() {
  const [params] = useSearchParams();
  const query = (params.get('q') ?? '').trim();
  const found = query ? searchProducts(query) : products;
  const any = found.length > 0;
  useEffect(() => { if (query && any) rememberSearch(query); }, [query, any]);

  const title = query ? `Results for “${query}”` : params.has('under') ? `Up to ${rupees(Number(params.get('under')) || 0)}` : 'All products';
  return (
    <div className="mn-container zk-listing-page">
      <title>{`${query || 'All products'} | ZapKart`}</title>
      {any ? (
        <>
          <h1>{title}</h1>
          <ProductListing key={query} products={found} />
        </>
      ) : (
        <>
          <EmptyState art={<Art name="no-results" />} title={<h1 className="zk-no-match">No matches for “{query}”</h1>} text="Try a shorter word or browse a category." />
          <section aria-labelledby="browse">
            <SectionHeader title="Browse categories" headingId="browse" />
            <ul className="mn-cattiles">{categories.map((c) => <li key={c.id}><CategoryTile category={c} linkAs={Link} to={`/category/${c.id}`} fromPrice={lowestPrice(c.id)} /></li>)}</ul>
          </section>
        </>
      )}
    </div>
  );
}
