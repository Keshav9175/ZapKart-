import { Clock, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router';
import { categories, findCategory, popularSearches, searchProducts } from '@/data/shop';
import { recentSearches } from '@/state/recent-searches';
import { defaultPack, rupees, SearchBar, type SuggestionGroup } from '@/zapkart';

function suggest(query: string): SuggestionGroup[] {
  const text = query.trim().toLowerCase();
  if (!text) {
    const recent = recentSearches();
    return [
      ...(recent.length ? [{ id: 'recent', label: 'Recent searches', layout: 'chips' as const, items: recent.map((label) => ({ id: label, label, icon: Clock })) }] : []),
      { id: 'popular', label: 'Popular near you', layout: 'chips', items: popularSearches.map((label) => ({ id: label, label, icon: TrendingUp })) },
    ];
  }
  const found = searchProducts(text).slice(0, 5);
  const shelves = categories.filter((c) => c.name.toLowerCase().includes(text)).slice(0, 2);
  return [
    ...(found.length
      ? [{
          id: 'products',
          label: 'Products',
          items: found.map((p) => {
            const category = findCategory(p.categoryId);
            const pack = defaultPack(p);
            return { id: p.id, label: p.name, meta: `${pack.label} · ${rupees(pack.price)}`, image: p.image, icon: category?.icon, tint: category?.tint };
          }),
        }]
      : []),
    ...(shelves.length
      ? [{ id: 'categories', label: 'Categories', items: shelves.map((c) => ({ id: c.id, label: c.name, image: c.image, tint: c.tint })) }]
      : []),
  ];
}

/** SearchBar joined to the catalogue and the router. */
export function ShopSearch() {
  const navigate = useNavigate();
  return (
    <SearchBar
      suggest={suggest}
      onSubmit={(q) => navigate(`/search?q=${encodeURIComponent(q)}`)}
      onPick={(item, group) =>
        navigate(group.id === 'products' ? `/product/${item.id}` : group.id === 'categories' ? `/category/${item.id}` : `/search?q=${encodeURIComponent(item.label)}`)
      }
    />
  );
}
