import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { confirmPayment, isSaved, paymentEnded, placeOrder } from '@/api/account';
import { ApiError } from '@/api/client';
import { isPlaced, type PlacedOrder } from '@/checkout/orders';
import { payWithRazorpay } from '@/checkout/razorpay';
import { timeOf } from '@/data/order-rules';
import { billRules, categories, findCategory, minOrder, storeFor } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { Alert, ArrivalBanner, Art, BillSummary, Button, ButtonLink, Card, CheckoutFact, CheckoutItem, closedText, closedTitle, EmptyState, Field, fullName, Input, PaymentWays, placeIcon, rupees, showPhone, Text, whenOpen, type PaymentWay } from '@/zapkart';

/** Cash is only taken up to this amount (the server checks the same). */
const CASH_LIMIT = 2000;
const FEW = 3;

/** What went wrong, shown beside the payment methods. */
interface Problem { title: string; text: string; again?: boolean; cash?: boolean; reload?: boolean; tone?: 'warning' | 'danger' }
const closed: Problem = { title: 'The payment wasn’t finished', text: 'No order was placed. Your cart is still here.', tone: 'warning' };
const declined: Problem = { title: 'The payment didn’t go through', text: 'No order was placed. Any money taken is returned automatically. Try again, or choose another way to pay below.', again: true, cash: true };

/** The server's answer, as words for the shopper. */
function problemOf(error: unknown): Problem {
  if (!(error instanceof ApiError)) return { title: 'Something went wrong', text: error instanceof Error ? error.message : 'No order was placed.', again: true };
  switch (error.code) {
    case 'OFFLINE': return { title: 'No internet connection', text: 'No order was placed. Check your connection, then try again.', again: true };
    case 'PRICE_CHANGED': return { title: 'Prices changed', text: `${error.message} Reload the page to see the new prices. Your cart stays.`, reload: true };
    case 'OUT_OF_STOCK': case 'NOT_AVAILABLE': return { title: 'Your cart needs a change', text: error.message };
    case 'COUPON_PROBLEM': return { title: 'Your coupon can’t be used', text: `${error.message} We took it off. Check the new total, then place the order.`, tone: 'warning' };
    case 'STORE_CLOSED': case 'NO_STORE': case 'TOO_SMALL': case 'NO_CASH': case 'TOO_MANY': return { title: 'This order can’t be placed yet', text: error.message };
    default: return { title: 'Something went wrong', text: `No order was placed. ${error.message}`, again: true };
  }
}

export function CheckoutPage() {
  const shop = useShop();
  const { account, synced, logInFor, putOrder } = useAccount();
  const { bill, lines, store, location, changeLocation, openLocation } = shop;
  const navigate = useNavigate();
  const [way, setWay] = useState<PaymentWay>('upi');
  const [note, setNote] = useState('');
  const [all, setAll] = useState(false);
  const [stage, setStage] = useState<'form' | 'waiting' | 'paying' | 'done'>('form');
  const [problem, setProblem] = useState<Problem>();
  /** Another way to pay: a message about the last payment no longer applies. Other problems (stock, prices) stay. */
  const chooseWay = (next: PaymentWay) => {
    setWay(next);
    if (problem === closed || problem?.again) setProblem(undefined);
  };
  const [noAddress, setNoAddress] = useState(false);
  const payCard = useRef<HTMLElement>(null);
  // Set before anything else happens, so a second press can never start a second order
  const locked = useRef(false);

  const guest = !account;
  // Only a saved address can be ordered to: the server copies it onto the order
  const address = account?.addresses.find((a) => a.id === location.id && isSaved(a.id));
  const usual = account?.addresses.find((a) => a.id === account.defaultId);
  const empty = lines.length === 0;
  useEffect(() => {
    if (guest && !empty) logInFor('/checkout', { replace: true });
  }, [guest, empty, logInFor]);
  // Once, on arrival. Right after log in the addresses and the saved cart are still on their way: wait for both.
  const placeAsked = useRef(false);
  const ready = !guest && !empty && (synced || Boolean(address));
  useEffect(() => {
    if (!ready || placeAsked.current) return;
    placeAsked.current = true;
    if (address) return;
    // The usual address, or the only one this store delivers to. Otherwise we ask.
    const near = account?.addresses.filter((a) => storeFor(a.pincode)?.id === store.id) ?? [];
    const place = near.find((a) => a.id === usual?.id) ?? (near.length === 1 ? near[0] : undefined);
    if (place) changeLocation(place, store);
    else openLocation();
    // Only on arrival, not when the address changes later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // Brings the message into view. On phones the button is far below it.
  useEffect(() => {
    if (problem) payCard.current?.scrollIntoView({ block: 'nearest' });
  }, [problem]);

  if (stage === 'done') return null;
  if (empty) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="empty-cart" />} page title="Your cart is empty" actions={<Button variant="primary" size="lg" onClick={() => navigate('/')}>Start shopping</Button>} />
      </div>
    );
  }
  if (!account) {
    return (
      <div className="mn-container py-16">
        <EmptyState art={<Art name="no-access" />} page title="Log in to check out" text="Your cart is saved." actions={<Button variant="primary" size="lg" onClick={() => logInFor('/checkout')}>Log in</Button>} />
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

  /** The order is in: empty what was ordered from the cart, and go to the "placed" page. */
  const finish = (order: PlacedOrder) => {
    putOrder(order);
    setStage('done');
    if (!order.checking) shop.takeOrdered(order.lines);
    // Takes the place of checkout in the history, so going back never opens it again
    navigate(`/order-placed/${order.id}`, { replace: true });
  };
  const stop = (next: Problem) => {
    locked.current = false;
    setStage('form');
    setProblem(next);
  };

  const pay = async () => {
    if (locked.current || checking) return;
    if (!address) {
      setNoAddress(true);
      document.getElementById('checkout-address')?.scrollIntoView({ block: 'center' });
      return;
    }
    locked.current = true;
    setProblem(undefined);
    setStage('waiting');
    let placed: Awaited<ReturnType<typeof placeOrder>>;
    try {
      // A new key for each press: the server makes one order per key, even if this request is sent twice
      // The coupon goes only while it takes something off (the bill already counts it); the server checks it again
      const couponCode = shop.coupon && !shop.couponProblem ? shop.coupon.code : undefined;
      placed = await placeOrder({ key: crypto.randomUUID(), addressId: address.id, lines, payment: method, note: note.trim() || undefined, couponCode, total: bill.total });
    } catch (error) {
      // The server knows better (fully used, already used by this shopper): take it off and load fresh coupons
      if (error instanceof ApiError && error.code === 'COUPON_PROBLEM') { shop.setCoupon(null); shop.refreshCoupons(); }
      // Gone from the shelf (or no longer sold): take it out of the cart, like the store would
      if (error instanceof ApiError && typeof error.data.productId === 'string' && (error.code === 'NOT_AVAILABLE' || error.data.left === 0)) shop.sellOut(error.data.productId);
      stop(problemOf(error));
      return;
    }
    if (!placed.payment) { finish(placed.order); return; } // cash on delivery

    setStage('paying');
    let outcome;
    try {
      outcome = await payWithRazorpay(placed.payment, { id: placed.order.id, method, name: fullName(account.user), email: account.user.email, phone: account.user.phone });
    } catch (error) {
      // The window never opened: cancel the order so its items go back on the shelf
      await paymentEnded(placed.order.id, 'closed').catch(() => undefined);
      stop({ title: 'The payment page didn’t open', text: (error as Error).message, again: true });
      return;
    }
    setStage('waiting');
    if (outcome.paid) {
      // Razorpay said paid: our server checks it. If that answer is lost, the order page keeps asking.
      const { paid: _paid, ...proof } = outcome;
      finish(await confirmPayment(placed.order.id, proof).catch(() => ({ ...placed.order, checking: true })));
      return;
    }
    // Closed or declined: the server asks Razorpay first, the money may have gone through after all
    const after = await paymentEnded(placed.order.id, outcome.reason).catch(() => undefined);
    if (after && !after.unpaid && !after.checking && after.status !== 'cancelled') { finish(after); return; }
    if (after) putOrder(after);
    stop(outcome.reason === 'closed' ? closed : declined);
  };

  const shown = all ? lines : lines.slice(0, FEW);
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
              ? <ArrivalBanner minutes={store.etaMinutes} from={store.name} timeOf={timeOf} />
              : <Alert tone="warning" title={closedTitle(store)} text={closedText(store)} />}
            <Field label="Note for the rider (optional)"><Input value={note} maxLength={80} disabled={busy} placeholder="Leave at the door" onChange={(e) => setNote(e.target.value)} /></Field>
          </Card>

          <section ref={payCard} className="mn-checkout-ways">
            <Card title="Payment method" titleAs="h2">
              {checking && <Alert tone="warning" title="We’re checking your last payment" text={`Please don’t pay again. Order ${checking.id}.`} actions={<ButtonLink as={Link} size="sm" to={`/order-placed/${checking.id}`}>See the status</ButtonLink>} />}
              {problem && (
                <Alert
                  tone={problem.tone ?? 'danger'} title={problem.title} text={problem.text}
                  actions={problem.reload ? <Button size="sm" onClick={() => window.location.reload()}>Reload prices</Button>
                    : problem.again && <><Button size="sm" disabled={busy} onClick={() => void pay()}>Try again</Button>{problem.cash && !cashOff && !cash && <Button size="sm" disabled={busy} onClick={() => chooseWay('cod')}>Pay cash on delivery</Button>}</>}
                />
              )}
              <PaymentWays value={method} onChange={chooseWay} cashOff={cashOff} disabled={busy} />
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
          <BillSummary bill={bill} deliveryFee={billRules.deliveryFee} />
          <div className="mn-checkout-pay">
            <div><span>To pay</span><strong>{rupees(bill.total)}</strong></div>
            <Button variant="primary" size="lg" loading={stage === 'waiting'} disabled={!store.open || short > 0 || stage === 'paying' || !!checking} onClick={() => void pay()}>
              {!store.open ? whenOpen(store) : short > 0 ? `Add ${rupees(short)} more to order` : cash ? 'Place order' : `Pay ${rupees(bill.total)}`}
            </Button>
          </div>
          <p className="mn-checkout-rules">Read our <Link to="/help/refunds">cancellation and refund rules</Link>.</p>
        </Card>
      </div>
    </>
  );
}
