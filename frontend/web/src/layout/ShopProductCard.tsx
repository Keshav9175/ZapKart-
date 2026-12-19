import { Link } from 'react-router';
import { categories, findCategory } from '@/data/shop';
import { useShop } from '@/state/shop-context';
import { defaultPack, ProductCard, type Product } from '@/zapkart';

/** ProductCard joined to the cart and the current store. */
export function ShopProductCard({ product }: { product: Product }) {
  const { inStore, quantityOf, limitOf, setQuantity } = useShop();
  const item = inStore(product);
  const pack = defaultPack(item);
  const category = findCategory(product.categoryId) ?? categories[0];
  return (
    <ProductCard
      product={item}
      pack={pack}
      tint={category.tint}
      fallbackIcon={category.icon}
      linkAs={Link}
      to={`/product/${product.id}`}
      quantity={quantityOf(product.id, pack.id)}
      max={limitOf(pack)}
      onQuantityChange={(n) => setQuantity(product, pack, n)}
    />
  );
}
