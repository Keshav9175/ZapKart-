import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { ButtonLink, Tabs } from '@/zapkart';
import { ResourceTable, type ResourceColumn } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { ProblemTag, ReplyTime, TicketStatusTag, useTicketActions } from '@admin/components/Ticket';
import { problemInfo, problemTypes, ticketStatusInfo, urgency } from '@admin/data/support';
import type { Ticket, TicketStatus } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { useHelpers, useMyTickets } from '@admin/state/tickets';

const tabs = Object.keys(ticketStatusInfo) as TicketStatus[];
const empties = {
  new: { art: 'all-done', title: 'No new tickets', text: 'New problems from shoppers show up here.' }, progress: { art: 'all-done', title: 'Nothing in progress', text: 'Tickets you are working on show up here.' },
  waiting: { art: 'all-done', title: 'Not waiting for anyone', text: 'Tickets where you asked the shopper something show up here.' }, solved: { art: 'no-orders', title: 'No solved tickets yet' },
} as const;

/** Every problem shoppers told us about, most urgent first. */
export default function Support() {
  const { customers, stores, staff, settings, orders } = useAdmin();
  const now = useNow();
  const { shownStores, can } = useSession();
  const tickets = useMyTickets();
  const helpers = useHelpers();
  const { menu, panels } = useTicketActions();
  const go = useNavigate();
  const [tab, setTab] = useState<TicketStatus>('new');
  const many = shownStores.length > 1;
  const name = (t: Ticket) => customers.find((c) => c.id === t.customerId)?.name ?? '';
  const storeName = (t: Ticket) => stores.find((s) => s.id === t.storeId)?.name ?? '';
  const helper = (t: Ticket) => staff.find((s) => s.id === t.assignedTo)?.name;

  const columns: ResourceColumn<Ticket>[] = [
    { key: 'id', header: 'Ticket', width: '9%', className: 'adm-col-num', strong: true, sortable: true, render: (t) => <Link to={`/support/${t.id}`} className="u-num" onClick={(e) => e.stopPropagation()}>{t.id}</Link> },
    { key: 'shopper', header: 'Shopper', className: 'adm-read', sortable: true, sortValue: name, render: name },
    { key: 'problem', header: 'Problem', width: '18%', sortable: true, sortValue: (t) => problemInfo[t.problem].label, render: (t) => <ProblemTag problem={t.problem} />, hide: 'phone' },
    { key: 'order', header: 'Order', width: '10%', hide: 'tablet', render: (t) => (t.orderId ? can('orders.view') ? <Link to={`/orders/${t.orderId}`} className="u-num" onClick={(e) => e.stopPropagation()}>{t.orderId}</Link> : t.orderId : <span className="u-muted">No order</span>) },
    ...(many ? [{ key: 'store', header: 'Store', hide: 'tablet' as const, sortable: true, sortValue: storeName, render: (t: Ticket) => storeName(t) || <span className="u-muted">None</span> }] : []),
    { key: 'who', header: 'Assigned to', hide: 'tablet', sortable: true, sortValue: (t) => helper(t) ?? '', render: (t) => helper(t) ?? <span className="u-muted">Nobody</span> },
    { key: 'due', header: tab === 'solved' ? 'Solved' : 'Time to reply', width: '13%', sortable: true, sortValue: (t) => urgency(t, settings), render: (t) => <ReplyTime ticket={t} /> },
    { key: 'status', header: 'Status', width: 148, hide: 'phone', render: (t) => <TicketStatusTag status={t.status} /> },
    { key: 'more', header: '', srHeader: 'Actions', width: 52, className: 'adm-col-more', render: (t) => menu(t) },
  ];
  return (
    <Screen title="Support" needs="tickets.view">
      <div className="adm-tabs-row">
        <Tabs aria-label="Tickets" value={tab} onChange={(v) => setTab(v as TicketStatus)} items={tabs.map((value) => ({ value, label: ticketStatusInfo[value].label, count: tickets.filter((t) => t.status === value).length }))} />
        {can('tickets.reply') && <ButtonLink as={Link} to="/support/new" variant="primary" icon={Plus}>New ticket</ButtonLink>}
      </div>
      <ResourceTable
        view={tab} uses={[customers, stores, staff, orders, settings, many, now]} label="Tickets" noun="tickets" rows={tickets.filter((t) => t.status === tab)} columns={columns} rowKey={(t) => t.id} onRowClick={(t) => go(`/support/${t.id}`)} empty={empties[tab]} defaultSort={{ key: 'due', direction: 'asc' }}
        search={{ placeholder: 'Search by ticket, order or shopper', text: (t) => `${t.id} ${t.orderId ?? ''} ${name(t)} ${storeName(t)}` }}
        filters={[
          { id: 'problem', label: 'Problem', options: problemTypes.map((value) => ({ value, label: problemInfo[value].label })), test: (t, v) => t.problem === v },
          ...(many ? [{ id: 'store', label: 'Store', options: [...shownStores.filter((s) => tickets.some((t) => t.storeId === s.id)).map((s) => ({ value: s.id, label: s.name })), ...(tickets.some((t) => !t.storeId) ? [{ value: 'none', label: 'No store' }] : [])], test: (t: Ticket, v: string) => (t.storeId ?? 'none') === v }] : []),
          { id: 'who', label: 'Assigned to', options: [{ value: 'none', label: 'Nobody' }, ...helpers.map((h) => ({ value: h.id, label: h.name }))], test: (t, v) => (t.assignedTo ?? 'none') === v },
        ]}
      />
      {panels}
    </Screen>
  );
}
