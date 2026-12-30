import { useId, useRef, useState, type CSSProperties, type ElementType, type HTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { asset, cx } from '../core/utils';
import { Button, ButtonGroup } from '../primitives/Button';
import { Text } from '../primitives/Text';
import { AddToCart, Price } from './Product';
import type { Category, Pack, Product } from './types';

export interface WheelItem {
  product: Product;
  pack: Pack;
  /** Gives the background colour and the "No. 1 in …" line. */
  category: Category;
}

export interface BestSellerWheelProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: ReactNode;
  text?: ReactNode;
  /** Line pattern behind the products: an SVG tile, tinted to match the aisle. */
  pattern?: string;
  /** One best seller per aisle, with photos. Looks best with 6 to 10. */
  items: WheelItem[];
  linkAs: ElementType;
  productTo: (product: Product) => string;
  categoryTo: (category: Category) => string;
  quantityOf: (item: WheelItem) => number;
  maxOf: (item: WheelItem) => number;
  onQuantityChange: (item: WheelItem, quantity: number) => void;
}

/** Degrees between two products on the wheel. */
const SPREAD = 22;

/**
 * Best sellers on a wheel. Drag, swipe, tap a side product or use the arrows to spin it. The
 * background takes the colour of the aisle, and the product in front can go straight to the cart.
 */
export function BestSellerWheel({ title, text, pattern, items, linkAs: LinkTag, productTo, categoryTo, quantityOf, maxOf, onQuantityChange, className, ...rest }: BestSellerWheelProps) {
  const headingId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef({ x: 0, at: 0, lastX: 0, lastTime: 0, speed: 0, active: false, moved: false });
  // Not limited to the list length, so the wheel can keep turning the same way.
  const [at, setAt] = useState(0);
  const [dragging, setDragging] = useState(false);

  const count = items.length;
  const wrap = (v: number) => ((v % count) + count) % count;
  const index = wrap(Math.round(at)) % count;
  const item: WheelItem | undefined = items[index];
  // Nothing in stock yet (a brand-new shop, or everything sold out): no wheel.
  if (!item) return null;
  const { product, pack, category } = item;

  const start = (e: PointerEvent) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, at, lastX: e.clientX, lastTime: e.timeStamp, speed: 0, active: true, moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d.active || !stage.current) return;
    const dx = e.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(dx) < 6) return;
      d.moved = true;
      stage.current.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    const step = Math.max(120, stage.current.clientWidth * 0.23);
    d.speed = (d.lastX - e.clientX) / step / Math.max(1, e.timeStamp - d.lastTime);
    d.lastX = e.clientX;
    d.lastTime = e.timeStamp;
    setAt(d.at - dx / step);
  };
  const end = () => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) return;
    setDragging(false);
    // A quick flick carries on to the next product or two.
    setAt((v) => Math.round(v + Math.max(-1.5, Math.min(1.5, d.speed * 160))));
  };

  return (
    <section className={cx('mn-wheel', `mn-tint--${category.tint}`, className)} aria-labelledby={headingId} data-fly-source {...rest}>
      {pattern && <span className="mn-wheel-pattern" aria-hidden style={{ '--pattern': `url("${asset(pattern)}")`, '--at': at.toFixed(3) } as CSSProperties} />}
      <div className="mn-wheel-head">
        <div>
          <h2 id={headingId} className="mn-wheel-title">{title}</h2>
          {text && <Text as="p" variant="body" className="mn-wheel-sub">{text}</Text>}
        </div>
        <ButtonGroup>
          <Button iconOnly icon={ChevronLeft} aria-label="Previous best seller" onClick={() => setAt(Math.round(at) - 1)} />
          <Button iconOnly icon={ChevronRight} aria-label="Next best seller" onClick={() => setAt(Math.round(at) + 1)} />
        </ButtonGroup>
      </div>

      <div ref={stage} className={cx('mn-wheel-stage', dragging && 'is-dragging')} aria-hidden onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        {items.map((it, i) => {
          const offset = wrap(i - at + count / 2) - count / 2;
          const far = Math.abs(offset);
          const angle = (offset * SPREAD * Math.PI) / 180;
          return (
            <div
              key={it.product.id}
              className="mn-wheel-item"
              data-fly-photo={i === index || undefined}
              onClick={() => {
                if (!drag.current.moved) setAt(Math.round(at + offset));
              }}
              style={{
                '--across': Math.sin(angle).toFixed(4),
                '--down': (1 - Math.cos(angle)).toFixed(4),
                '--turn': `${(offset * SPREAD * 0.6).toFixed(2)}deg`,
                '--size': Math.max(0.4, 1 - far * 0.3).toFixed(3),
                opacity: Math.max(0, Math.min(1, 3 - far)).toFixed(3),
                zIndex: 10 - Math.round(far),
              } as CSSProperties}
            >
              <img src={asset(it.product.image ?? '')} alt="" width={560} height={560} draggable={false} loading="lazy" decoding="async" />
            </div>
          );
        })}
      </div>

      <div className="mn-wheel-info">
        <div key={product.id} className="mn-wheel-words" aria-live="polite">
          <LinkTag className="mn-wheel-aisle" to={categoryTo(category)}>No. 1 in {category.name}<ArrowRight aria-hidden /></LinkTag>
          <h3 className="mn-wheel-name"><LinkTag to={productTo(product)}>{product.name}</LinkTag></h3>
        </div>
        <div className="mn-wheel-buy">
          <span className="mn-wheel-price"><Price price={pack.price} mrp={pack.mrp} size="lg" /><span>{pack.label}</span></span>
          <AddToCart key={product.id} size="lg" label="Add to cart" name={product.name} quantity={quantityOf(item)} max={maxOf(item)} onChange={(n) => onQuantityChange(item, n)} />
        </div>
      </div>
    </section>
  );
}
