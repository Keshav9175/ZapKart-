import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { ArrowRight, Bike, ShoppingCart, Zap } from 'lucide-react';
import { useCountUp } from '../core/motion';
import { cx } from '../core/utils';
import type { IconType } from '../core/types';
import { Alert } from '../feedback/Alert';
import { EmptyState } from '../feedback/EmptyState';
import { Progress } from '../feedback/Progress';
import { Art } from '../illustrations/Art';
import { Drawer } from '../overlays/Drawer';
import { Button } from '../primitives/Button';
import { Text } from '../primitives/Text';
import { plural, rupees } from './format';
import { AddToCart, ProductImage } from './Product';
import { closedText, closedTitle, whenOpen } from './store-hours';
import type { Bill, CartLine, StoreBranch, Tint } from './types';

/* --------------------------------------------------- FreeDeliveryProgress */

export interface FreeDeliveryProgressProps extends HTMLAttributes<HTMLDivElement> {
  itemTotal: number;
  /** Order value that makes delivery free. */
  goal: number;
}

/** One short line: how much more to add for free delivery, and a thin bar. Same height once it is reached. */
export function FreeDeliveryProgress({ itemTotal, goal, className, ...rest }: FreeDeliveryProgressProps) {
  const left = Math.max(0, goal - itemTotal);
  return (
    <div className={cx('mn-freeship', className)} {...rest}>
      <Bike aria-hidden />
      <span aria-live="polite">{left ? <><b>{rupees(left)}</b> more for free delivery</> : 'You have free delivery'}</span>
      <Progress size="sm" value={Math.min(itemTotal, goal)} max={goal} label="Progress to free delivery" />
    </div>
  );
}

/* --------------------------------------------------------------- CartItem */

export interface CartItemProps {
  line: CartLine;
  tint: Tint;
  fallbackIcon: IconType;
  max: number;
  onQuantityChange: (quantity: number) => void;
  linkAs?: ElementType;
  /** Makes the name a link to the product. */
  to?: string;
  onNavigate?: () => void;
}

/** One line of the cart. The price is for all units. With quantity 0 it offers the product with an Add button. */
export function CartItem({ line: { product, pack, quantity }, tint, fallbackIcon, max, onQuantityChange, linkAs: LinkTag = 'a', to, onNavigate }: CartItemProps) {
  return (
    <li className="mn-cart-item">
      <ProductImage src={product.image} alt="" tint={tint} fallbackIcon={fallbackIcon} />
      <div className="mn-cart-item-text">
        <Text as="p" variant="item-title">
          {to ? <LinkTag {...(LinkTag === 'a' ? { href: to } : { to })} onClick={onNavigate} className="mn-plain-link">{product.name}</LinkTag> : product.name}
        </Text>
        <Text variant="meta">{pack.label}</Text>
        {quantity >= max && <span className="mn-product-low">{max <= 0 ? 'Sold out' : max === pack.stock ? `Only ${max} in stock` : `Limit of ${max} per order`}</span>}
      </div>
      <div className="mn-cart-item-end">
        {/* Sold out while it was in the cart: the only thing left to do is take it out */}
        {max <= 0 && quantity > 0
          ? <Button size="sm" aria-label={`Remove ${product.name}`} onClick={() => onQuantityChange(0)}>Remove</Button>
          : <AddToCart name={product.name} quantity={quantity} max={max} onChange={onQuantityChange} />}
        <span className="mn-cart-item-price"><span className="u-sr">Price </span>{rupees(pack.price * Math.max(1, quantity))}</span>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------ BillSummary */

export interface BillSummaryProps extends HTMLAttributes<HTMLElement> {
  bill: Bill;
  /** Normal delivery fee, struck through when delivery is free. */
  deliveryFee: number;
  /** Short version for the cart: items, delivery, handling, then the total with the saving. */
  plain?: boolean;
  /** "Paid" once the order is placed. Default "To pay". */
  totalLabel?: string;
}

/** Every charge on its own line, savings first, total last. */
export function BillSummary({ bill, deliveryFee, plain, totalLabel = 'To pay', className, ...rest }: BillSummaryProps) {
  const total = useCountUp(bill.total);
  return (
    <section className={cx('mn-bill', plain && 'mn-bill--plain', className)} aria-label="Bill summary" {...rest}>
      {!plain && <Text as="h3" variant="section-title">Bill summary</Text>}
      <dl>
        {plain ? <div><dt>Items</dt><dd>{rupees(bill.itemTotal)}</dd></div> : <div><dt>Items at MRP</dt><dd>{rupees(bill.mrpTotal)}</dd></div>}
        {!plain && bill.savings > 0 && <div className="is-saving"><dt>Discount</dt><dd>−{rupees(bill.savings)}</dd></div>}
        <div>
          <dt>Delivery</dt>
          <dd>{bill.delivery === 0 ? <><s>{rupees(deliveryFee)}</s> <strong>Free</strong></> : rupees(bill.delivery)}</dd>
        </div>
        <div><dt>Handling</dt><dd>{rupees(bill.handling)}</dd></div>
        {bill.couponOff > 0 && <div className="is-saving"><dt>Coupon</dt><dd>−{rupees(bill.couponOff)}</dd></div>}
        <div className="is-total">
          <dt>{plain ? 'Total' : totalLabel}{plain && bill.savings + bill.couponOff > 0 && <span>You save {rupees(bill.savings + bill.couponOff)}</span>}</dt>
          <dd>{rupees(total)}</dd>
        </div>
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------- CartDrawer */

export interface CartDrawerProps {
  open?: boolean;
  onClose?: () => void;
  bill: Bill;
  store: StoreBranch;
  /** "Home", shown in the delivery line. */
  destination: string;
  freeDeliveryFrom: number;
  deliveryFee: number;
  /** Smallest item total that can be ordered. */
  minOrder?: number;
  /** CartItems. */
  children: ReactNode[];
  /** One or two CartItems with quantity 0 that are enough to make delivery free. */
  suggestions?: ReactNode[];
  /** Coupon line above the charges, usually <CouponRow>. */
  coupon?: ReactNode;
  onCheckout: () => void;
  onBrowse?: () => void;
  /** Show in the page flow, for the component preview. */
  inline?: boolean;
}

/**
 * The cart, over any page. Items come first, then what is left for free delivery, then charges.
 * The total sits right under the charges. The checkout button repeats it and stays on screen.
 */
export function CartDrawer({
  open, onClose, bill, store, destination, freeDeliveryFrom, deliveryFee, minOrder = 0, children, suggestions = [], coupon, onCheckout, onBrowse, inline,
}: CartDrawerProps) {
  const empty = bill.count === 0;
  const short = minOrder - bill.itemTotal;
  return (
    <Drawer
      open={open}
      onClose={onClose}
      inline={inline}
      className="mn-cart"
      title={
        <>
          Your cart
          {!empty && (
            <span className="mn-cart-eta">
              {store.open && <Zap aria-hidden />}
              {store.open ? `${store.etaMinutes} min to ${destination} · ` : ''}{plural(bill.count, 'item')}
            </span>
          )}
        </>
      }
      footer={
        empty ? undefined : (
          <Button variant="primary" size="lg" disabled={!store.open || short > 0} onClick={onCheckout} className="mn-cart-checkout">
            {!store.open ? whenOpen(store) : short > 0 ? `Add ${rupees(short)} more to order` : `Go to checkout · ${rupees(bill.total)}`}
          </Button>
        )
      }
    >
      {empty ? (
        <EmptyState
          art={<Art name="empty-cart" />}
          title="Your cart is empty"
          text={`Add ${rupees(freeDeliveryFrom)} or more and delivery is free.`}
          actions={onBrowse && <Button variant="primary" size="lg" onClick={onBrowse}>Start shopping</Button>}
        />
      ) : (
        <>
          {!store.open && <Alert tone="warning" title={closedTitle(store)} text={closedText(store)} />}
          <FreeDeliveryProgress itemTotal={bill.itemTotal} goal={freeDeliveryFrom} />
          <ul className="mn-cart-items">{children}</ul>
          {suggestions.length > 0 && (
            <section className="mn-cart-ideas" aria-label="Add one for free delivery">
              <h4>Add one for free delivery</h4>
              <ul className="mn-cart-items">{suggestions}</ul>
            </section>
          )}
          {coupon}
          <BillSummary plain bill={bill} deliveryFee={deliveryFee} />
        </>
      )}
    </Drawer>
  );
}

/* ---------------------------------------------------------- MobileCartBar */

export interface MobileCartBarProps {
  count: number;
  total: number;
  /** Short note under the count: "₹45 more for free delivery". */
  note?: string;
  onOpen: () => void;
  /** Show in the page flow, for the component preview. */
  inline?: boolean;
}

/** Green bar at the bottom of phone screens while the cart has something in it. */
export function MobileCartBar({ count, total, note, onOpen, inline }: MobileCartBarProps) {
  if (count === 0) return null;
  return (
    <div className={cx('mn-cartbar', inline && 'is-inline')}>
      <button type="button" onClick={onOpen}>
        <ShoppingCart aria-hidden />
        <span className="mn-cartbar-text">
          <strong>{plural(count, 'item')} · {rupees(total)}</strong>
          {note && <span>{note}</span>}
        </span>
        <span className="mn-cartbar-action">View cart<ArrowRight aria-hidden /></span>
      </button>
    </div>
  );
}
