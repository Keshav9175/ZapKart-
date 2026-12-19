import { Link, useNavigate, useParams } from 'react-router';
import { Banknote, Clock, X } from 'lucide-react';
import { isPlaced } from '@/checkout/orders';
import { TestPendingEnd } from '@/checkout/TestPayment';
import { isActive } from '@/data/account';
import { findProduct } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { Art, Button, ButtonLink, CheckoutFact, EmptyState, IconBox, paymentWays, PlacedMark, placeIcon, rupees, Text } from '@/zapkart';

/** The end of checkout: placed, still checking the payment, or the payment failed after checking. */
export function OrderPlacedPage() {
  const { id } = useParams();
  const { account, endPayment } = useAccount();
  const { lines, setQuantity } = useShop();
  const navigate = useNavigate();
  const order = account?.orders.find((o) => o.id === id);
  if (!isPlaced(order)) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="no-orders" />} title="We can’t find this order" actions={<Button variant="primary" size="lg" onClick={() => navigate('/account/orders')}>See your orders</Button>} />
      </div>
    );
  }
  const { address, bill, payment, checking, unpaid } = order;
  const cash = payment === 'cod';
  const placed = !checking && !unpaid;

  // The cart is normally still there. After a refresh it is filled again from this order.
  const again = () => {
    if (!lines.length) order.lines.forEach((l) => {
      const product = findProduct(l.productId);
      const pack = product?.packs.find((p) => p.id === l.packId);
      if (product && pack) setQuantity(product, pack, l.quantity);
    });
    navigate('/checkout');
  };

  const head = checking ? { icon: <IconBox tone="warning" icon={Clock} />, title: 'We’re checking your payment', text: 'Please don’t pay again. This can take a few minutes, and you can leave this page.' }
    : unpaid ? { icon: <IconBox tone="danger" icon={X} />, title: 'The payment didn’t go through', text: 'No order was placed. Any money taken is returned automatically.' }
    : { icon: <PlacedMark />, title: 'Order placed', text: isActive(order) ? `It arrives in about ${order.etaMinutes} minutes.` : undefined };

  return (
    <div className="mn-container">
      <div className="mn-placed">
        <div className="mn-placed-head" aria-live="polite" key={head.title}>
          {head.icon}
          <Text as="h1" variant="page-title">{head.title}</Text>
          {head.text && <p>{head.text}</p>}
        </div>
        <div className="mn-rows">
          <div className="mn-placed-line"><span>Order number</span><strong>{order.id}</strong></div>
          <div className="mn-placed-line"><span>{placed && !cash ? 'Paid' : placed ? 'To pay' : 'Amount'}</span><strong>{rupees(bill.total)}</strong></div>
          <div className="mn-placed-line"><span>Payment method</span><strong>{paymentWays[payment].label}</strong></div>
          {cash && <div><CheckoutFact icon={Banknote} title={`Keep ${rupees(bill.total)} in cash ready`} /></div>}
          {placed && <div><CheckoutFact icon={placeIcon(address)} title={address.label}><span>{address.line}, {address.pincode}</span></CheckoutFact></div>}
        </div>
        <div className="mn-placed-actions">
          {unpaid ? <Button variant="primary" size="lg" onClick={again}>Try again</Button>
            : <ButtonLink as={Link} to={checking ? '/account/orders' : `/account/orders/${order.id}`} variant="primary" size="lg">{checking ? 'See your orders' : 'Track order'}</ButtonLink>}
          <ButtonLink as={Link} to="/" size="lg">Continue shopping</ButtonLink>
        </div>
        {checking && <TestPendingEnd onEnd={(paid) => endPayment(order.id, paid)} />}
      </div>
    </div>
  );
}
