import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Bike, CircleHelp, CircleX, Download, NotebookPen, PackagePlus, RotateCcw, Store } from 'lucide-react';
import { isPlaced, type PlacedOrder } from '@/checkout/orders';
import { isActive } from '@/data/account';
import { arrivesBy, boughtLine, canCancel, fixText, isLate, itemsIn, moneyGoesTo, orderLabel, when } from '@/data/order-rules';
import { billRules, categories, findCategory } from '@/data/shop';
import { downloadBill } from '@/orders/bill-pdf';
import { OrderProgress } from '@/orders/OrderProgress';
import { ShopRequestRow } from '@/orders/ShopRequestRow';
import { useOrderAgain } from '@/orders/useOrderAgain';
import { useAccount } from '@/state/account-context';
import { AccountPage, Art, Badge, BillSummary, Button, ButtonLink, Card, CheckoutFact, CheckoutItem, EmptyState, FixRow, paymentWays, placeIcon, ReasonDialog, RowsLoading, rupees, showPhone, useToast } from '@/zapkart';

const cancelReasons = ['I ordered by mistake', 'I want to change the items', 'The address is wrong', 'It takes too long'];

function headline(o: PlacedOrder): { title: string; text?: string } {
  if (o.unpaid) return { title: 'Payment failed', text: 'No order was placed. Any money taken is returned automatically.' };
  if (o.status === 'cancelled') return { title: 'Cancelled', text: [o.times?.cancelled && when(o.times.cancelled), o.cancelReason].filter(Boolean).join('. ') };
  if (o.status === 'delivered') return { title: 'Delivered', text: `${when(o.times?.delivered ?? o.placedAt)}${o.rider ? `, by ${o.rider}` : ''}` };
  return { title: `Arrives by ${arrivesBy(o)}`, text: isLate(o) ? 'Sorry, your order is running late.' : undefined };
}

export function OrderPage() {
  const { id } = useParams();
  const { account, cancelOrder, synced } = useAccount();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { again, dialog } = useOrderAgain();
  const [cancelling, setCancelling] = useState(false);
  const order = account?.orders.find((o) => o.id === id);
  const page = { linkAs: Link, backTo: '/account/orders', backLabel: 'Back to your orders', deep: true };

  if (!isPlaced(order) && !synced) return <AccountPage title="Order" {...page}><RowsLoading rows={3} /></AccountPage>;
  if (!isPlaced(order)) {
    return <AccountPage title="Order not found" {...page}><EmptyState art={<Art name="no-orders" />} title="We can’t find this order" actions={<Button variant="primary" size="lg" onClick={() => navigate('/account/orders')}>See your orders</Button>} /></AccountPage>;
  }
  const { address, bill, payment } = order;
  const active = isActive(order);
  const label = orderLabel(order);
  const head = headline(order);
  const requests = account?.requests.filter((r) => r.orderId === order.id) ?? [];
  const paid = payment === 'cod' ? order.status === 'delivered' : !order.checking && !order.unpaid;
  const save = () => {
    try {
      downloadBill(order);
      toast({ title: 'Bill downloaded' });
    } catch {
      toast({ title: 'The bill could not be downloaded', text: 'Try again in a moment.' });
    }
  };

  return (
    <AccountPage title={`Order ${order.id}`} {...page}>
      <div className="mn-one-order">
        <Card as="section" aria-label="Status">
          <div className="mn-order-now">
            <div>
              <div aria-live="polite"><h2>{head.title}</h2>{head.text && <p>{head.text}</p>}</div>
              {active && <Badge tone={isLate(order) ? 'warning' : label.tone}>{isLate(order) ? 'Running late' : label.label}</Badge>}
            </div>
            {active && <OrderProgress order={order} />}
            {order.status === 'out_for_delivery' && order.rider && <CheckoutFact icon={Bike} title={`${order.rider} is bringing your order`} />}
            <div className="mn-order-actions">
              {!active && <Button variant="primary" icon={RotateCcw} onClick={() => again(order)}>Order again</Button>}
              {!order.unpaid && <ButtonLink as={Link} to={`/account/orders/${order.id}/help`} icon={CircleHelp}>Get help</ButtonLink>}
              {canCancel(order) && <Button variant="danger-ghost" onClick={() => setCancelling(true)}>Cancel order</Button>}
            </div>
          </div>
        </Card>

        {!!order.fixes?.length && <section className="mn-rows" aria-label="Refunds and replacements">{order.fixes.map((f) => <FixRow key={f.id} {...fixText(order, f)} />)}</section>}
        {requests.length > 0 && <ul className="mn-rows" aria-label="Support requests">{requests.map((r) => <ShopRequestRow key={r.id} request={r} short />)}</ul>}

        <div className="mn-order-cols">
          <div className="mn-order-col">
            <Card as="section" title={itemsIn(order.lines)} titleAs="h2">
              <ul className="mn-checkout-items">
                {order.lines.map((l) => {
                  const line = boughtLine(l);
                  const category = findCategory(line.product.categoryId) ?? categories[0];
                  return <CheckoutItem key={`${l.productId}-${l.packId}`} line={line} tint={category.tint} fallbackIcon={category.icon} />;
                })}
              </ul>
            </Card>
            <Card as="section" aria-label="Delivery">
              <div className="mn-card-body mn-order-facts">
                <CheckoutFact icon={placeIcon(address)} title={address.label}>
                  <span>{address.line}, {address.pincode}</span>
                  <span>{address.receiver}{address.phone && `, ${showPhone(address.phone)}`}</span>
                </CheckoutFact>
                {order.storeName && <CheckoutFact icon={Store} title={`From ${order.storeName}`} />}
                {order.note && <CheckoutFact icon={NotebookPen} title="Note for the rider"><span>{order.note}</span></CheckoutFact>}
              </div>
            </Card>
          </div>
          <div className="mn-order-col">
            <Card as="section" title="Bill" titleAs="h2" actions={!order.unpaid && !order.checking && <Button size="sm" variant="ghost" icon={Download} onClick={save}>Download bill</Button>}>
              <BillSummary bill={bill} deliveryFee={billRules.deliveryFee} totalLabel={order.replaces ? 'Total' : paid ? 'Paid' : payment === 'cod' && active ? 'To pay' : 'Total'} />
              <div className="mn-order-paid">
                {/* A free replacement has nothing to pay: say what it replaces instead of the payment way */}
                {order.replaces
                  ? <CheckoutFact icon={PackagePlus} title="Free replacement"><span>For order <Link to={`/account/orders/${order.replaces}`}>{order.replaces}</Link></span></CheckoutFact>
                  : <CheckoutFact icon={paymentWays[payment].icon} title={paymentWays[payment].label}>{order.coupon && bill.couponOff > 0 && <span>Coupon {order.coupon} used</span>}</CheckoutFact>}
              </div>
            </Card>
          </div>
        </div>
      </div>
      <ReasonDialog
        open={cancelling} onClose={() => setCancelling(false)} icon={CircleX} title="Cancel this order?" label="Why are you cancelling?" reasons={cancelReasons} confirm="Cancel order" cancel="Keep order"
        text={payment === 'cod' ? 'You have not paid anything yet.' : `${rupees(bill.total)} goes back to ${moneyGoesTo[payment]} in 1 to 3 days.`}
        onConfirm={(reason) => {
          // It may have been packed while the pop-up was open
          if (!canCancel(order)) { toast({ title: 'This order is packed already', text: 'It can’t be cancelled any more.' }); return; }
          // The store may have packed it a moment ago: the server has the last word
          cancelOrder(order.id, reason).then(
            () => toast({ title: 'Order cancelled' }),
            (error: Error) => toast({ title: 'The order wasn’t cancelled', text: error.message }),
          );
        }}
      />
      {dialog}
    </AccountPage>
  );
}
