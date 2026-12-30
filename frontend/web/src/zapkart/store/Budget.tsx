import { useState, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { Slider } from '../forms/Number';
import { defaultPack, isSoldOut, plural, rupees } from './format';
import { ProductRow } from './Section';
import type { Product } from './types';

export interface BudgetShelfProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  products: Product[];
  /** Budget shown first, in rupees. */
  start: number;
  min: number;
  max: number;
  step: number;
  renderCard: (product: Product) => ReactNode;
  linkAs: ElementType;
  /** Link to every product under this budget. */
  to: (limit: number) => string;
}

/** Drag the price and the shelf refills with what fits, closest to the budget first. */
export function BudgetShelf({ products, start, min, max, step, renderCard, linkAs, to, ...rest }: BudgetShelfProps) {
  const [limit, setLimit] = useState(start);
  const price = (p: Product) => defaultPack(p).price;
  const fits = products.filter((p) => !isSoldOut(p) && price(p) <= limit).sort((a, b) => price(b) - price(a));
  // Everything is sold out: no budget would show a product.
  if (products.every(isSoldOut)) return null;
  return (
    <ProductRow
      {...rest}
      title={<>Up to <span className="u-num">{rupees(limit)}</span></>}
      text={`${plural(fits.length, 'item')} in your budget`}
      linkAs={linkAs}
      to={to(limit)}
      controls={
        <div className="mn-budget">
          <span aria-hidden>{rupees(min)}</span>
          <Slider className="mn-budget-slider" aria-label="Your budget" min={min} max={max} step={step} value={limit} onChange={setLimit} showValue={false} format={(v) => `Up to ${rupees(v)}, ${plural(fits.length, 'item')}`} />
          <span aria-hidden>{rupees(max)}</span>
        </div>
      }
    >
      {fits.map(renderCard)}
    </ProductRow>
  );
}
