import { useEffect, useRef, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { Plus, Star, Zap } from 'lucide-react';
import { flyToCart } from '../core/motion';
import { asset, cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Badge } from '../data/Badge';
import { ChoiceCard, RadioGroup } from '../forms/Choice';
import { NumberStepper } from '../forms/Number';
import { Button } from '../primitives/Button';
import { Text } from '../primitives/Text';
import { discountPercent, plural, rupees, unitPrice } from './format';
import type { Diet, Pack, Product, Tint } from './types';

/* ---------------------------------------------------------------- VegMark */

export interface VegMarkProps extends HTMLAttributes<HTMLSpanElement> {
  diet: Diet;
  /** Show the word next to the mark. */
  withLabel?: boolean;
}

/** The food label Indian shoppers look for: green dot for veg, brown triangle for non-veg. */
export function VegMark({ diet, withLabel, className, ...rest }: VegMarkProps) {
  const label = diet === 'veg' ? 'Vegetarian' : 'Non-vegetarian';
  return (
    <span className={cx('mn-veg', `mn-veg--${diet}`, className)} {...(withLabel ? {} : { role: 'img', 'aria-label': label })} {...rest}>
      <svg viewBox="0 0 16 16" aria-hidden>
        <rect x="1" y="1" width="14" height="14" rx="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth="2" />
        {diet === 'veg' ? <circle cx="8" cy="8" r="4" fill="currentColor" /> : <path d="M8 4l4 8H4z" fill="currentColor" />}
      </svg>
      {withLabel && label}
    </span>
  );
}

/* ------------------------------------------------------------------ Price */

export interface PriceProps extends HTMLAttributes<HTMLSpanElement> {
  price: number;
  mrp: number;
  size?: 'sm' | 'lg';
  /** Adds "15% off" after the price. */
  showDiscount?: boolean;
}

/** Selling price with the printed MRP struck through when there is a discount. */
export function Price({ price, mrp, size = 'sm', showDiscount, className, ...rest }: PriceProps) {
  const off = discountPercent(price, mrp);
  return (
    <span className={cx('mn-price', size === 'lg' && 'mn-price--lg', className)} {...rest}>
      <span className="u-sr">Price </span>
      <span className="mn-price-now">{rupees(price)}</span>
      {off > 0 && (
        <>
          <span className="u-sr"> MRP </span>
          <s className="mn-price-mrp">{rupees(mrp)}</s>
        </>
      )}
      {showDiscount && off > 0 && <Badge tone="solid-primary" size="lg">{off}% off</Badge>}
    </span>
  );
}

/* ----------------------------------------------------------- DeliveryTime */

export interface DeliveryTimeProps extends HTMLAttributes<HTMLSpanElement> {
  minutes: number;
  /** Text before the time, e.g. "Delivery in". */
  prefix?: string;
}

/** "9 min" with the ZapKart bolt. */
export function DeliveryTime({ minutes, prefix, className, ...rest }: DeliveryTimeProps) {
  return (
    <span className={cx('mn-eta', className)} {...rest}>
      <Zap aria-hidden />
      {prefix && <span className="mn-eta-prefix">{prefix} </span>}
      {minutes} min
    </span>
  );
}

/* ----------------------------------------------------------- ProductImage */

export interface ProductImageProps extends HTMLAttributes<HTMLDivElement> {
  src?: string;
  /** Empty when the product name is written next to the photo. */
  alt: string;
  tint: Tint;
  /** Shown when there is no photo yet. */
  fallbackIcon: IconType;
  dimmed?: boolean;
  /** Load straight away: the main photo of a page. */
  eager?: boolean;
}

/** Square product photo on a soft tint. Products without a photo show their category icon. */
export function ProductImage({ src, alt, tint, fallbackIcon: Icon, dimmed, eager, className, children, ...rest }: ProductImageProps) {
  return (
    <div className={cx('mn-product-image', `mn-tint--${tint}`, dimmed && 'is-dimmed', className)} {...rest}>
      {src ? (
        <img src={asset(src)} alt={alt} width={560} height={560} loading={eager ? 'eager' : 'lazy'} decoding="async" />
      ) : (
        <span className="mn-product-image-empty" {...(alt ? { role: 'img', 'aria-label': alt } : {})}>
          <Icon aria-hidden />
        </span>
      )}
      {children}
    </div>
  );
}

/* -------------------------------------------------------------- AddToCart */

export interface AddToCartProps {
  /** Product name, read out with each button. */
  name: string;
  quantity: number;
  /** 0 means sold out. */
  max: number;
  onChange: (quantity: number) => void;
  size?: 'md' | 'lg';
  /** Fill the width of the parent. */
  block?: boolean;
  /** "Add" in cards, "Add to cart" on the product page. */
  label?: string;
  className?: string;
}

/** Add button that turns into a − 1 + stepper. Going below 1 takes the item out of the cart. */
export function AddToCart({ name, quantity, max, onChange, size = 'md', block, label = 'Add', className }: AddToCartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  // The button and the stepper replace each other, so keyboard focus has to follow.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    ref.current?.querySelector<HTMLElement>(quantity > 0 ? 'input' : 'button')?.focus({ preventScroll: true });
  }, [quantity]);

  const change = (next: number) => {
    const swaps = next === 0 || quantity === 0;
    moveFocus.current = swaps && Boolean(ref.current?.contains(document.activeElement));
    if (next > quantity) flyToCart(ref.current?.closest('.mn-product, [data-fly-source]'));
    onChange(next);
  };

  return (
    <div ref={ref} className={cx('mn-add', `mn-add--${size}`, block && 'mn-add--block', className)}>
      {max === 0 ? (
        <Button size={size} variant="soft" disabled block aria-label={`${name} is sold out`}>Sold out</Button>
      ) : quantity === 0 ? (
        <Button size={size} variant={size === 'lg' ? 'primary' : 'tint'} iconEnd={size === 'lg' ? undefined : Plus} block onClick={() => change(1)} aria-label={`${label}: ${name}`}>
          {label}
        </Button>
      ) : (
        <NumberStepper value={quantity} onChange={change} min={0} max={max} unitLabel={name} aria-label={`Quantity of ${name}`} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------ ProductCard */

export interface ProductCardProps {
  product: Product;
  /** Pack sold from this card. */
  pack: Pack;
  tint: Tint;
  fallbackIcon: IconType;
  /** Link component, e.g. react-router `Link`. */
  linkAs?: ElementType;
  to: string;
  quantity: number;
  max: number;
  onQuantityChange: (quantity: number) => void;
  className?: string;
}

/** Stock at or below this number shows "Only n left". */
const LOW_STOCK = 5;

/** A product in a row or grid. The whole card opens the product; the button adds it. */
export function ProductCard({ product, pack, tint, fallbackIcon, linkAs: LinkTag = 'a', to, quantity, max, onQuantityChange, className }: ProductCardProps) {
  const soldOut = pack.stock === 0;
  const off = discountPercent(pack.price, pack.mrp);
  const target = LinkTag === 'a' ? { href: to } : { to };
  return (
    <article className={cx('mn-product', className)}>
      <ProductImage src={product.image} alt="" tint={tint} fallbackIcon={fallbackIcon} dimmed={soldOut}>
        {off > 0 && !soldOut && <Badge tone="solid-primary" className="mn-product-off">{off}% off</Badge>}
        {product.diet && <VegMark diet={product.diet} className="mn-product-veg" />}
      </ProductImage>
      <div className="mn-product-body">
        <Text as="h3" variant="item-title" className="mn-product-name">
          <LinkTag {...target} className="mn-product-link">{product.name}</LinkTag>
        </Text>
        <Text as="p" variant="meta" className="mn-product-pack">
          {pack.label}
          {product.packs.length > 1 && <span className="mn-product-sizes">{plural(product.packs.length, 'size')}</span>}
        </Text>
        {!soldOut && pack.stock <= LOW_STOCK && <span className="mn-product-low">Only {pack.stock} left</span>}
      </div>
      <div className="mn-product-foot">
        <Price price={pack.price} mrp={pack.mrp} />
        <AddToCart name={product.name} quantity={quantity} max={max} onChange={onQuantityChange} block />
      </div>
    </article>
  );
}

/* ------------------------------------------------------- PackSizeSelector */

export interface PackSizeSelectorProps {
  packs: Pack[];
  value: string;
  onChange: (packId: string) => void;
  label?: string;
}

/** Pack sizes side by side with the price per 100 g, so the better deal is easy to see. */
export function PackSizeSelector({ packs, value, onChange, label = 'Pack size' }: PackSizeSelectorProps) {
  return (
    <RadioGroup aria-label={label} value={value} onChange={onChange} className="mn-packs">
      {packs.map((p) => (
        <ChoiceCard
          key={p.id}
          value={p.id}
          disabled={p.stock === 0}
          title={p.label}
          description={p.stock === 0 ? 'Sold out' : `${rupees(p.price)} · ${unitPrice(p)}`}
        />
      ))}
    </RadioGroup>
  );
}

/* ------------------------------------------------------------ RatingBadge */

export interface RatingLineProps extends HTMLAttributes<HTMLSpanElement> {
  rating: number;
  count: number;
  children?: ReactNode;
}

/** Compact "4.6 ★ (5,120)" for a product title. */
export function RatingLine({ rating, count, className, children, ...rest }: RatingLineProps) {
  return (
    <span className={cx('mn-rating-line', className)} {...rest}>
      <Star aria-hidden />
      <strong>{rating.toFixed(1)}</strong>
      <span className="u-sr"> out of 5 stars, </span>
      <span>{count.toLocaleString('en-IN')} {count === 1 ? 'rating' : 'ratings'}</span>
      {children}
    </span>
  );
}
