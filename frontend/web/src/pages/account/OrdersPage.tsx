import { Link, useNavigate } from 'react-router';
import { isPlaced, type PlacedOrder } from '@/checkout/orders';
import { isActive } from '@/data/account';
import { ShopOrderRow } from '@/orders/ShopOrderRow';
import { useOrderAgain } from '@/orders/useOrderAgain';
import { useAccount } from '@/state/account-context';
import { AccountPage, Art, Button, ButtonLink, EmptyState, RowsLoading } from '@/zapkart';

export function OrdersPage() {
  const { account, synced } = useAccount();
  const navigate = useNavigate();
  // Until the API answers once, the browser's copy may be old: show the loading rows
  const { again, dialog } = useOrderAgain();
  const orders = (account?.orders ?? []).filter(isPlaced).sort((a, b) => b.placedAt - a.placedAt);
  // The one closest to the door comes first
  const onWay = (o: PlacedOrder) => Number(o.status === 'out_for_delivery');
  const now = orders.filter(isActive).sort((a, b) => onWay(b) - onWay(a));
  const past = orders.filter((o) => !isActive(o));

  return (
    <AccountPage title="Your orders" linkAs={Link} backTo="/account">
      {!synced && orders.length === 0 ? <RowsLoading rows={4} photos /> : orders.length === 0 ? (
        <EmptyState art={<Art name="no-orders" />} title="No orders yet" actions={<Button variant="primary" size="lg" onClick={() => navigate('/')}>Start shopping</Button>} />
      ) : (
        <div className="mn-order-groups">
          {now.length > 0 && (
            <section>
              <h2>Current orders</h2>
              <ul className="mn-rows">{now.map((o) => <ShopOrderRow key={o.id} order={o} action={<ButtonLink as={Link} variant="primary" to={o.checking ? `/order-placed/${o.id}` : `/account/orders/${o.id}`}>{o.checking ? 'See status' : 'Track'}</ButtonLink>} />)}</ul>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2>Past orders</h2>
              <ul className="mn-rows">{past.map((o) => <ShopOrderRow key={o.id} order={o} action={<Button onClick={() => again(o)}>Order again</Button>} />)}</ul>
            </section>
          )}
        </div>
      )}
      {dialog}
    </AccountPage>
  );
}
