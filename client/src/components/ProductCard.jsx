import { Plus } from "lucide-react";
import Badge from "./Badge.jsx";
import Button from "./Button.jsx";
import ProductThumb from "./ProductThumb.jsx";

// One product tile on the Home page.
// onAdd: what happens when "Add" is clicked (Home sends it to the cart).
// adding: true while that request is running, so the button shows a spinner.
function ProductCard({ product, onAdd, adding = false }) {
  const price = product.discounted_price || product.price;
  const hasDiscount = Boolean(product.discounted_price) && product.discounted_price < product.price;
  const percentOff = hasDiscount
    ? Math.round(((product.price - product.discounted_price) / product.price) * 100)
    : 0;
  const outOfStock = product.stock === 0;

  return (
    <article className="glass group flex flex-col gap-3 rounded-3xl p-3 transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_40px_-20px_var(--color-brand-shade)] animate-fade-up">
      <div className="relative">
        <ProductThumb
          name={product.name}
          image={product.image?.[0]}
          className="aspect-square w-full rounded-2xl transition duration-300 group-hover:scale-[1.02]"
          letterClass="text-5xl"
        />
        {hasDiscount && (
          <Badge variant="brand" className="absolute left-2.5 top-2.5">
            {percentOff}% OFF
          </Badge>
        )}
        {outOfStock && (
          <Badge variant="neutral" className="absolute right-2.5 top-2.5">
            Out of stock
          </Badge>
        )}
      </div>

      <div className="px-0.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{product.name}</h3>
        {product.unit && <p className="mt-0.5 text-xs text-muted">{product.unit}</p>}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 px-0.5 pb-1">
        <div className="leading-tight">
          <p className="text-base font-bold">₹{price}</p>
          {hasDiscount && <p className="text-xs text-muted line-through">₹{product.price}</p>}
        </div>
        <Button variant="soft" size="sm" onClick={onAdd} loading={adding} disabled={outOfStock}>
          {!adding && <Plus strokeWidth={2.5} />}
          Add
        </Button>
      </div>
    </article>
  );
}

// A grey placeholder card with the same shape, shown while products load.
export function ProductCardSkeleton() {
  return (
    <div className="glass flex flex-col gap-3 rounded-3xl p-3" aria-hidden="true">
      <div className="aspect-square animate-pulse rounded-2xl bg-brand-100/60" />
      <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-brand-100/70" />
      <div className="h-3 w-1/3 animate-pulse rounded-full bg-brand-100/60" />
      <div className="mt-2 flex items-center justify-between">
        <div className="h-5 w-12 animate-pulse rounded-full bg-brand-100/70" />
        <div className="h-9 w-16 animate-pulse rounded-xl bg-brand-100/70" />
      </div>
    </div>
  );
}

export default ProductCard;
