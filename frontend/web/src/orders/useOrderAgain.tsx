import { useState, type ReactNode } from 'react';
import { ShoppingCart } from 'lucide-react';
import type { PlacedOrder } from '@/checkout/orders';
import { itemsIn } from '@/data/order-rules';
import { findProduct } from '@/data/shop';
import { useShop } from '@/state/shop-context';
import { Button, IconBox, Modal, rupees } from '@/zapkart';

interface Change { key: string; name: string; text: string; was?: number; price?: number }

/** Puts an old order in the cart again and says what is sold out, limited or has a new price. Render `dialog` on the page. */
export function useOrderAgain(): { again: (order: PlacedOrder) => void; dialog: ReactNode } {
  const { inStore, limitOf, quantityOf, setQuantity, openCart } = useShop();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ added: number; changes: Change[] }>({ added: 0, changes: [] });

  const again = (order: PlacedOrder) => {
    const changes: Change[] = [];
    let added = 0;
    order.lines.forEach((l) => {
      const key = `${l.productId}/${l.packId}`;
      const found = findProduct(l.productId);
      const product = found && inStore(found);
      const pack = product?.packs.find((p) => p.id === l.packId);
      if (!product || !pack || pack.stock === 0) { changes.push({ key, name: l.name, text: 'Sold out' }); return; }
      const now = quantityOf(product.id, pack.id);
      const next = Math.min(limitOf(pack), now + l.quantity);
      if (next > now) setQuantity(product, pack, next);
      added += next - now;
      if (next - now < l.quantity) changes.push({ key: `${key}-few`, name: l.name, text: next > now ? `Only ${next - now} more could be added` : 'You already have the most you can order' });
      if (pack.price !== l.price) changes.push({ key: `${key}-price`, name: l.name, text: 'New price', was: l.price, price: pack.price });
    });
    if (!changes.length) { openCart(); return; }
    setResult({ added, changes });
    setOpen(true);
  };

  const dialog = (
    <Modal
      open={open} onClose={() => setOpen(false)} size="sm" icon={<IconBox size="lg" tone={result.added ? 'primary' : 'warning'} icon={ShoppingCart} />}
      title={result.added ? `${itemsIn([{ quantity: result.added }])} added to your cart` : 'Nothing was added'}
      footer={<><Button onClick={() => setOpen(false)}>Close</Button><Button variant="primary" onClick={() => { setOpen(false); openCart(); }}>See cart</Button></>}
    >
      <ul className="mn-checkout-items">
        {result.changes.map((c) => (
          <li key={c.key} className="mn-checkout-change">
            <div><strong>{c.name}</strong><span>{c.text}</span></div>
            {c.price !== undefined && <b><s>{rupees(c.was ?? 0)}</s> {rupees(c.price)}</b>}
          </li>
        ))}
      </ul>
    </Modal>
  );
  return { again, dialog };
}
