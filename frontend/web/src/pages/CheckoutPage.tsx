import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Clock } from 'lucide-react';
import { isPlaced, nextOrderId, orderLines, type PlacedOrder } from '@/checkout/orders';
import { TestPayment, type PaymentResult } from '@/checkout/TestPayment';
import { billRules, categories, findCategory, minOrder, storeFor } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { Alert, Art, BillSummary, Button, ButtonLink, Card, CheckoutFact, CheckoutItem, couponTerms, CouponRow, EmptyState, Field, Input, paymentWays, PaymentWays, placeIcon, rupees, showPhone, Text, type PaymentWay } from '@/zapkart';

/** Cash is only taken up to this amount. */
const CASH_LIMIT = 2000;
const FEW = 3;

/** What went wrong, shown beside the payment methods. */
const notes: Partial<Record<PaymentResult, { title: string; text: string; again?: boolean; cash?: boolean }>> = {
  closed: { title: 'The payment wasn’t finished', text: 'No order was placed. Your cart is still here.' },
  failed: { title: 'The payment didn’t go through', text: 'No order was placed. Any money taken is returned automatically. Try again, or choose another way to pay below.', again: true, cash: true },
  offline: { title: 'No internet connection', text: 'No order was placed. Check your connection, then try again.', again: true },
  error: { title: 'Something went wrong', text: 'No order was placed. Any money taken is returned automatically.', again: true },
};

export function CheckoutPage() {
  const shop = useShop();
  const { account, logInFor, addOrder } = useAccount();
  const { bill, lines, store, location, coupon, couponProblem, changeLocation, openLocation } = shop;
  const navigate = useNavigate();
  const [way, setWay] = useState<PaymentWay>('upi');
  const [note, setNote] = useState('');
  const [all, setAll] = useState(false);
  const [stage, setStage] = useState<'form' | 'waiting' | 'paying' | 'done'>('form');
  const [result, setResult] = useState<PaymentResult>();
  const [noAddress, setNoAddress] = useState(false);
  // Name of the item that sold out while paying
  const [soldOut, setSoldOut] = useState<string>();
  const payCard = useRef<HTMLElement>(null);
  // Set before anything else happens, so a second press can never start a second order
  const locked = useRef(false);
  const windowOpen = useRef(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const guest = !account;
  const address = account?.addresses.find((a) => a.id === location.id);
  const usual = account?.addresses.find((a) => a.id === account.defaultId);
  const empty = lines.length === 0;
  useEffect(() => {
    if (guest && !empty) logInFor('/checkout', { replace: true });
  }, [guest, empty, logInFor]);
  useEffect(() => {
    if (guest || address || empty) return;
    // The usual address is used when the same store delivers there. Otherwise we ask.
    if (usual && storeFor(usual.pincode)?.id === store.id) changeLocation(usual, store);
    else openLocation();
    // Only on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest]);

  // Brings the message into view. On phones the button is far below it.
  useEffect(() => {
    if (result) payCard.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  if (stage === 'done') return null;
  if (empty) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="empty-cart" />} title={soldOut ? `${soldOut} sold out while you were paying` : 'Your cart is empty'} text={soldOut && 'No order was placed. Your money will be returned.'} actions={<Button variant="primary" size="lg" onClick={() => navigate('/')}>Start shopping</Button>} />
      </div>
    );
  }
  if (!account) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="no-access" />} title="Log in to check out" text="Your cart is saved." actions={<Button variant="primary" size="lg" onClick={() => logInFor('/checkout')}>Log in</Button>} />
      </div>
    );
  }

  const cashOff = bill.total > CASH_LIMIT ? `Only for orders up to ${rupees(CASH_LIMIT)}` : undefined;
  const method = way === 'cod' && cashOff ? 'upi' : way;
  const cash = method === 'cod';
  const short = minOrder - bill.itemTotal;
  const busy = stage !== 'form';
  // A payment that is still being checked. Nobody should pay twice.
  const checking = account.orders.find((o) => isPlaced(o) && o.checking);

  const place = (pending = false) => {
    if (!address) return;
    const order: PlacedOrder = {
      id: nextOrderId(account.orders), status: 'placed', placedAt: Date.now(), etaMinutes: store.etaMinutes, storeId: store.id,
      lines: orderLines(lines), bill, coupon: coupon && !couponProblem ? coupon.code : undefined, address, note: note.trim() || undefined, payment: method, checking: pending || undefined,
    };
    setStage('done');
    addOrder(order);
    // While the payment is being checked the cart stays
    if (!pending) shop.takeOrdered(order.lines);
    // Takes the place of checkout in the history, so going back never opens it again
    navigate(`/order-placed/${order.id}`, { replace: true });
  };

  const pay = () => {
    if (locked.current || checking) return;
    if (!address) {
      setNoAddress(true);
      document.getElementById('checkout-address')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (!navigator.onLine) { setResult('offline'); return; }
    locked.current = true;
    setResult(undefined);
    setSoldOut(undefined);
    setStage('waiting');
    timer.current = window.setTimeout(() => {
      if (cash) { place(); return; }
      windowOpen.current = true;
      setStage('paying');
    }, 900);
  };

  const finish = (next: PaymentResult) => {
    // Only the first answer counts
    if (!windowOpen.current) return;
    windowOpen.current = false;
    if (next === 'success' || next === 'pending') { place(next === 'pending'); return; }
    if (next === 'soldout') {
      setSoldOut(lines[0].product.name);
      shop.sellOut(lines[0].product.id);
    }
    locked.current = false;
    setStage('form');
    setResult(next);
  };

  const shown = all ? lines : lines.slice(0, FEW);
  const problem = result === 'soldout' ? { title: `${soldOut} sold out while you were paying`, text: 'No order was placed. Your money will be returned. We took it out of your cart.', again: false, cash: false } : result && notes[result];
  return (
    <>
      <div className="mn-container mn-checkout">
        <Text as="h1" variant="page-title">Checkout</Text>
        <div className="mn-checkout-steps">
          <Card as="section" id="checkout-address" title="Delivery address" titleAs="h2" actions={address && <Button size="sm" variant="ghost" disabled={busy} onClick={openLocation}>Change</Button>}>
            {address ? (
              <CheckoutFact icon={placeIcon(address)} title={address.label}>
                <span>{address.line}, {address.pincode}</span>
                <span>{address.receiver}{address.phone && `, ${showPhone(address.phone)}`}</span>
              </CheckoutFact>
            ) : (
              <>
                {noAddress && <Alert tone="danger" title="Add your full address" text="The rider needs it to find you." />}
                <Button onClick={openLocation}>Add delivery address</Button>
              </>
            )}
          </Card>

          <Card as="section" title="Delivery time" titleAs="h2">
            {store.open
              ? <CheckoutFact icon={Clock} title={`About ${store.etaMinutes} minutes`}><span>From {store.name}</span></CheckoutFact>
              : <Alert tone="warning" title={`${store.name} is closed`} text={`Your cart is saved. You can order from ${store.opensAt}.`} />}
            <Field label="Note for the rider (optional)"><Input value={note} maxLength={80} disabled={busy} placeholder="Leave at the door" onChange={(e) => setNote(e.target.value)} /></Field>
          </Card>

          <section ref={payCard} className="mn-checkout-ways">
            <Card title="Payment method" titleAs="h2">
              {checking && <Alert tone="warning" title="We’re checking your last payment" text={`Please don’t pay again. Order ${checking.id}.`} actions={<ButtonLink as={Link} size="sm" to={`/order-placed/${checking.id}`}>See the status</ButtonLink>} />}
              {problem && (
                <Alert
                  tone={result === 'closed' ? 'warning' : 'danger'} title={problem.title} text={problem.text}
                  actions={problem.again && <><Button size="sm" disabled={busy} onClick={pay}>Try again</Button>{problem.cash && !cashOff && !cash && <Button size="sm" disabled={busy} onClick={() => setWay('cod')}>Pay cash on delivery</Button>}</>}
                />
              )}
              <PaymentWays value={method} onChange={setWay} cashOff={cashOff} disabled={busy} />
            </Card>
          </section>
        </div>

        <Card as="section" className="mn-checkout-sum" title="Order summary" titleAs="h2" actions={<Button size="sm" variant="ghost" disabled={busy} onClick={shop.openCart}>Edit cart</Button>}>
          <div>
            <ul className="mn-checkout-items">
              {shown.map((line) => {
                const category = findCategory(line.product.categoryId) ?? categories[0];
                return <CheckoutItem key={`${line.product.id}-${line.pack.id}`} line={line} tint={category.tint} fallbackIcon={category.icon} />;
              })}
            </ul>
            {lines.length > FEW && <Button size="sm" variant="ghost" className="mn-checkout-all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${lines.length} products`}</Button>}
          </div>
          <CouponRow coupons={shop.coupons} applied={coupon} problem={couponProblem} check={shop.checkCoupon} terms={(c) => couponTerms(c, (id) => findCategory(id)?.name ?? id)} onChange={shop.setCoupon} />
          <BillSummary bill={bill} deliveryFee={billRules.deliveryFee} />
          <div className="mn-checkout-pay">
            <div><span>To pay</span><strong>{rupees(bill.total)}</strong></div>
            <Button variant="primary" size="lg" loading={stage === 'waiting'} disabled={!store.open || short > 0 || stage === 'paying' || !!checking} onClick={pay}>
              {!store.open ? `Opens at ${store.opensAt}` : short > 0 ? `Add ${rupees(short)} more to order` : cash ? 'Place order' : `Pay ${rupees(bill.total)}`}
            </Button>
          </div>
          <p className="mn-checkout-rules">Read our <Link to="/help/refunds">cancellation and refund rules</Link>.</p>
        </Card>
      </div>
      <TestPayment open={stage === 'paying'} amount={bill.total} method={paymentWays[method].label} onResult={finish} />
    </>
  );
}
