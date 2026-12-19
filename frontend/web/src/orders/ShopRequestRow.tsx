import { Link } from 'react-router';
import { when } from '@/data/order-rules';
import { problemInfo, requestStatusInfo, type SupportRequest } from '@/data/support';
import { RequestRow } from '@/zapkart';

/** RequestRow filled from a support request. */
export const ShopRequestRow = ({ request, short }: { request: SupportRequest; /** On the page of its order. */ short?: boolean }) => (
  <RequestRow
    linkAs={Link} to={`/account/requests/${request.id}`} icon={problemInfo[request.problem].icon} title={problemInfo[request.problem].label} status={requestStatusInfo[request.status]}
    meta={[!short && request.orderId && `Order ${request.orderId}`, when(request.createdAt)].filter(Boolean).join(' · ')}
  />
);
