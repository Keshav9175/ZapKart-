import type { ReactNode } from 'react';
import { Checkbox, NumberStepper, rupees } from '@/zapkart';
import { lineInfo } from '@admin/data/rules';
import type { Order, OrderLine } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { ProductCell } from './Stock';

export interface LinePickerProps {
  order: Order;
  value: OrderLine[];
  onChange: (next: OrderLine[]) => void;
  /** How many of this item can be chosen, and a short note such as "Already refunded". */
  limit?: (line: OrderLine) => { max: number; note?: ReactNode };
}

const same = (a: OrderLine, b: OrderLine) => a.productId === b.productId && a.packId === b.packId;

/** Choose items of an order, and how many of each. */
export function LinePicker({ order, value, onChange, limit = (l) => ({ max: l.quantity }) }: LinePickerProps) {
  const { products } = useAdmin();
  return (
    <ul className="adm-pick adm-line-picker">
      {lineInfo(order, products).map((l) => {
        const { max, note } = limit(l);
        const picked = value.find((v) => same(v, l));
        const set = (quantity: number) => onChange(quantity ? [...value.filter((v) => !same(v, l)), { productId: l.productId, packId: l.packId, quantity, price: l.price }] : value.filter((v) => !same(v, l)));
        return (
          <li key={l.productId + l.packId} className={max === 0 ? 'is-off' : undefined}>
            <Checkbox aria-label={l.product.name} checked={!!picked} disabled={max === 0} onChange={(e) => set(e.target.checked ? max : 0)} />
            <button type="button" className="adm-line-hit" tabIndex={-1} disabled={max === 0} onClick={() => set(picked ? 0 : max)}><ProductCell product={l.product} meta={note ?? `${l.pack.label} · ${rupees(l.each)}`} /></button>
            {max > 1 ? <NumberStepper aria-label={`How many ${l.product.name}`} min={1} max={max} value={picked?.quantity ?? max} disabled={!picked} onChange={set} /> : <strong className="adm-qty">× {Math.max(max, 1)}</strong>}
          </li>
        );
      })}
    </ul>
  );
}
