import { Link, useParams, useSearchParams } from 'react-router';
import { findCategory, productsIn } from '@/data/shop';
import { ProductListing } from '@/layout/ProductListing';
import { Art, Breadcrumb, ButtonLink, EmptyState, SegmentedControl, type Category } from '@/zapkart';

export function CategoryPage() {
  const category = findCategory(useParams().id ?? '');
  if (!category) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="no-results" />} page title="We can’t find this category" text="It may have been removed." actions={<ButtonLink as={Link} to="/" variant="primary" size="lg">Back to home</ButtonLink>} />
      </div>
    );
  }
  // A new category starts again with nothing half-dragged
  return <CategoryView key={category.id} category={category} />;
}

function CategoryView({ category }: { category: Category }) {
  const [params, setParams] = useSearchParams();
  const all = productsIn(category.id);
  const shelves = category.subcategories.filter((name) => all.some((p) => p.subcategory === name)); // no empty shelves
  const shelf = shelves.find((name) => name === params.get('shelf')) ?? '';
  // Another shelf has other brands and prices, so only the sort order stays
  const choose = (name: string) => {
    const next = new URLSearchParams();
    if (name) next.set('shelf', name);
    if (params.get('sort')) next.set('sort', params.get('sort')!);
    setParams(next, { replace: true });
  };

  return (
    <div className="mn-container zk-listing-page">
      <title>{`${category.name} | ZapKart`}</title>
      <Breadcrumb items={[{ label: 'Home', as: Link, to: '/' }, { label: category.name }]} />
      <h1>{category.name}</h1>
      {all.length > 0
        ? (
          <ProductListing key={shelf} products={shelf ? all.filter((p) => p.subcategory === shelf) : all}>
            {shelves.length > 1 && <SegmentedControl variant="pills" aria-label="Shelves" className="zk-shelves" value={shelf} onChange={choose} options={[{ value: '', label: 'All' }, ...shelves.map((name) => ({ value: name, label: name }))]} />}
          </ProductListing>
        )
        : <EmptyState art={<Art name="no-results" />} title="Nothing here yet" text="We’re still filling this aisle." actions={<ButtonLink as={Link} to="/" variant="primary" size="lg">Back to home</ButtonLink>} />}
    </div>
  );
}
