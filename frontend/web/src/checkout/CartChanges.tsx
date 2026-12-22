import { PackageX } from 'lucide-react';
import type { CartChange } from '@/state/shop-context';
import { Button, IconBox, Modal, rupees } from '@/zapkart';

/** Says exactly what changed in the cart. Nothing continues until the shopper accepts it. */
export function CartChanges({ changes, open, onClose, onAccept }: { changes: CartChange[]; open: boolean; onClose: () => void; onAccept: () => void }) {
  return (
    <Modal
      open={open} onClose={onClose} size="sm" title="Your cart changed" icon={<IconBox size="lg" tone="warning" icon={PackageX} />}
      footer={<><Button onClick={onClose}>Back to cart</Button><Button variant="primary" onClick={onAccept}>Accept and continue</Button></>}
    >
      <ul className="mn-checkout-items">
        {changes.map((c) => (
          <li key={`${c.productId}/${c.packId}`} className="mn-checkout-change">
            <div><strong>{c.name}</strong><span>{c.price === undefined ? 'Sold out. We’ll take it out of your cart.' : 'The price changed.'}</span></div>
            {c.price !== undefined && <b><s>{rupees(c.was)}</s> {rupees(c.price)}</b>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
