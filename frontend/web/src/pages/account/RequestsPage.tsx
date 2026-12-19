import { Link, useNavigate } from 'react-router';
import { ShopRequestRow } from '@/orders/ShopRequestRow';
import { useFirstLoad } from '@/orders/useFirstLoad';
import { useAccount } from '@/state/account-context';
import { AccountPage, Art, Button, EmptyState, RowsLoading } from '@/zapkart';

/** Ones that wait for the shopper first, then open ones, then solved ones. */
const rank = { waiting: 0, new: 1, progress: 1, solved: 2 };

export function RequestsPage() {
  const { account } = useAccount();
  const navigate = useNavigate();
  const loading = useFirstLoad('requests');
  const requests = [...(account?.requests ?? [])].sort((a, b) => rank[a.status] - rank[b.status] || b.createdAt - a.createdAt);
  return (
    <AccountPage title="Support requests" linkAs={Link} backTo="/account">
      {requests.length === 0 ? (
        <EmptyState art={<Art name="all-done" />} title="No support requests" actions={<Button variant="primary" size="lg" onClick={() => navigate('/help')}>Get help</Button>} />
      ) : loading ? <RowsLoading rows={4} /> : <ul className="mn-rows">{requests.map((r) => <ShopRequestRow key={r.id} request={r} />)}</ul>}
    </AccountPage>
  );
}
