import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BanknoteArrowUp, Download, Pause, Play, Diff } from 'lucide-react';
import { Alert, Badge, Button, Card, cx, DescriptionList, rupees, Table, Tabs } from '@/zapkart';
import { PagedTable } from '@admin/components/PagedTable';
import { MissingBankAlert, PayoutStatusTag, PayoutSum, usePayoutActions } from '@admin/components/Payout';
import { ResourceTable } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { NotFound, type StateProps } from '@admin/components/States';
import { dayText } from '@admin/components/StoreFields';
import { ago, dayOf } from '@admin/data/clock';
import { money, weekText, type Payout, type PayoutStatus } from '@admin/data/payouts';
import { maskAccount } from '@admin/data/storeForm';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { usePayout, usePayouts, useReloadPayouts } from '@admin/state/payouts';
import { ApiError } from '@/api/client';
import { getPayout } from '@admin/api/payouts';
import { useFailure } from '@admin/api/access';
import { useSession } from '@admin/state/Session';

type Tab = 'pay' | 'week' | 'hold' | 'paid';
/** A week that ended at or below zero has nothing left to do, so it sits with the paid ones. */
const tabOf: Record<PayoutStatus, Tab> = { due: 'pay', overdue: 'pay', week: 'week', hold: 'hold', paid: 'paid', none: 'paid' };
const tabs: [Tab, string][] = [['pay', 'To pay'], ['week', 'This week'], ['hold', 'On hold'], ['paid', 'Paid']];
const unique = <T,>(list: T[]) => [...new Set(list)];

export default function Payouts() {
  const all = usePayouts();
  const reload = useReloadPayouts();
  // Fresh numbers each time the page opens: orders delivered since then count
  useEffect(() => { reload(); }, [reload]);
  const { stores } = useAdmin();
  const now = useNow();
  const go = useNavigate();
  const { menu, dialogs, download, owner } = usePayoutActions();
  const [tab, setTab] = useState<Tab>('pay');
  const rows = all.filter((p) => tabOf[p.status] === tab);
  const total = rows.reduce((n, p) => n + p.toPay, 0);
  const storeNames = (p: Payout) => p.stores.map((s) => stores.find((x) => x.id === s.storeId)?.name ?? s.storeId).join(', ');
  const empties: Record<Tab, StateProps> = {
    pay: { art: 'all-done', title: 'Nothing to pay', text: 'A new payout is made every Monday.' },
    week: { art: 'no-data', title: 'No sales this week yet' },
    hold: { art: 'all-done', title: 'Nothing on hold' },
    paid: { art: 'no-data', title: 'No payouts yet', text: 'Paid payouts stay here.' },
  };
  const totals: Record<Tab, string> = { pay: 'Total to pay', week: 'So far', hold: 'On hold', paid: 'Total paid' };
  return (
    <Screen title={owner ? 'My payouts' : 'Payouts'} needs="payouts.view">
      <div className="adm-tabs-row"><Tabs aria-label="Payouts" value={tab} onChange={(v) => setTab(v as Tab)} items={tabs.map(([value, label]) => ({ value, label, count: all.filter((p) => tabOf[p.status] === value).length }))} /><Button icon={Download} onClick={() => download(rows)}>Download</Button></div>
      <ResourceTable
        view={tab} uses={[stores, now]} wide={false} label="Payouts" noun="payouts" rows={rows} rowKey={(p) => p.id} onRowClick={(p) => go(`/payouts/${p.id}`)} empty={empties[tab]}
        filters={[
          { id: 'week', label: 'Week', options: unique(all.map((p) => p.week)).map((w) => ({ value: String(w), label: weekText(w) })), test: (p, v) => String(p.week) === v },
          ...(owner ? [] : [{ id: 'owner', label: 'Owner', options: unique(all.map((p) => p.partner)).filter((p, i, list) => list.findIndex((x) => x.id === p.id) === i).map((p) => ({ value: p.id, label: p.name })), test: (p: Payout, v: string) => p.partnerId === v }]),
        ]}
        tools={<span className="adm-total">{totals[tab]} <strong className="u-num">{rupees(total)}</strong></span>}
        columns={[
          ...(owner ? [] : [{ key: 'owner', width: '14.5%', header: 'Owner', strong: true, sortable: true, sortValue: (p: Payout) => p.partner.name, render: (p: Payout) => <Link to={`/payouts/${p.id}`} onClick={(e) => e.stopPropagation()}>{p.partner.name}</Link> }]),
          { key: 'stores', width: owner ? '26%' : '17%', header: 'Stores', hide: 'tablet', render: (p) => <span className="u-muted">{storeNames(p)}</span> },
          { key: 'week', width: '11%', header: 'Week', sortable: true, strong: owner, sortValue: (p) => p.week, hide: owner ? undefined : 'phone', render: (p) => (owner ? <Link to={`/payouts/${p.id}`} onClick={(e) => e.stopPropagation()}>{weekText(p.week)}</Link> : weekText(p.week)) },
          { key: 'sold', width: '9%', header: 'Items sold', numeric: true, hide: 'phone', sortable: true, sortValue: (p) => p.sold, render: (p) => rupees(p.sold) },
          { key: 'refunds', width: '8%', header: 'Refunds', numeric: true, hide: 'tablet', sortable: true, sortValue: (p) => p.refunds, render: (p) => rupees(p.refunds) },
          { key: 'commission', width: '9%', header: 'Commission', numeric: true, hide: 'tablet', sortable: true, sortValue: (p) => p.commission, render: (p) => money(p.commission) },
          { key: 'pay', width: '10.5%', header: tab === 'paid' ? 'Amount paid' : 'Amount to pay', numeric: true, className: 'adm-key', sortable: true, sortValue: (p) => p.toPay, render: (p) => rupees(p.toPay) },
          { key: 'due', width: '6.5%', header: 'Due', hide: 'phone', sortable: true, sortValue: (p) => p.due, render: (p) => <span className={cx(p.status === 'overdue' && 'adm-bad')}>{dayOf(p.due)}</span> },
          { key: 'status', width: '9%', header: 'Status', render: (p) => <PayoutStatusTag payout={p} /> },
          { key: 'act', header: '', srHeader: 'Actions', width: 64, className: 'adm-col-more', render: menu },
        ]}
      />
      {dialogs}
    </Screen>
  );
}

/* ----------------------------------------------------------------- Details */

export function PayoutDetail() {
  const { id } = useParams();
  const all = usePayouts();
  const shown = usePayout(id);
  const { putPayout } = useAdmin();
  const failed = useFailure();
  const [missing, setMissing] = useState(false);
  // Its orders, refunds and history come with the payout itself
  useEffect(() => {
    if (!id) return;
    let live = true;
    getPayout(id).then((p) => { if (live) putPayout(p); }, (e: unknown) => { if (live && e instanceof ApiError && e.status === 404) setMissing(true); else failed(e); });
    return () => { live = false; };
  }, [id, putPayout, failed]);
  const { stores } = useAdmin();
  const { can } = useSession();
  const now = useNow();
  const { dialogs, ask, can: may, ready, statement, owner } = usePayoutActions();
  const [list, setList] = useState('orders');
  const p = missing ? undefined : shown;
  const title = owner ? 'My payouts' : 'Payouts';
  const back = { to: '/payouts', label: title };
  if (!p) return <Screen title="Payout not found" needs="payouts.view" back={back}><NotFound what="payout" back="/payouts" backLabel="See all payouts" /></Screen>;
  const storeName = (x: string) => stores.find((s) => s.id === x)?.name ?? x;
  const many = p.stores.length > 1;
  const order = (x: string) => (can('orders.view') ? <Link className="u-num" to={`/orders/${x}`}>{x}</Link> : <span className="u-num">{x}</span>);
  const others = all.filter((x) => x.partnerId === p.partnerId && x.id !== p.id);
  const storeCol = many ? [{ key: 'store', header: 'Store', className: 'adm-hide-phone', render: (o: { storeId: string }) => storeName(o.storeId) }] : [];
  return (
    <Screen
      title={owner ? weekText(p.week) : `${p.partner.name}, ${weekText(p.week)}`} badge={<PayoutStatusTag payout={p} />} needs="payouts.view" back={back}
      actions={<>
        <Button icon={Download} onClick={() => statement(p)}>Download statement</Button>
        {may.adjust(p) && <Button icon={Diff} onClick={() => ask('adjust', p)}>Add adjustment</Button>}
        {may.hold(p) && <Button icon={Pause} onClick={() => ask('hold', p)}>Put on hold</Button>}
        {may.release(p) && <Button variant="primary" icon={Play} onClick={() => ask('release', p)}>Release</Button>}
        {may.pay(p) && <Button variant="primary" icon={BanknoteArrowUp} disabled={!ready(p)} onClick={() => ask('pay', p)}>Mark as paid</Button>}
      </>}
    >
      <div className="adm-stack">
        {p.status === 'hold' && p.hold && <Alert tone="warning" title="This payout is on hold" text={`${p.hold.reason}. ${p.hold.by}, ${ago(p.hold.at, now)}.`} />}
        {p.status === 'overdue' && ready(p) && <Alert tone="danger" title="This payout is overdue" text={`It was due on ${dayOf(p.due)}.`} />}
        {p.status !== 'paid' && p.status !== 'none' && <MissingBankAlert partner={p.partner} onAdd={() => ask('bank', p)} />}
        <div className="adm-two">
          <div className="adm-stack">
            <Card as="section" title="How it adds up" titleAs="h2"><PayoutSum payout={p} onRemove={may.adjust(p) ? (a) => ask('remove', p, a) : undefined} /></Card>
            {many && (
              <Card as="section" title="Stores" titleAs="h2" flush>
                <Table caption="Each store" wrap="flush" rows={p.stores} rowKey="storeId" columns={[
                  { key: 'store', header: 'Store', strong: true, render: (s) => storeName(s.storeId) },
                  { key: 'orders', header: 'Orders', numeric: true, className: 'adm-hide-phone', render: (s) => s.orders.toLocaleString('en-IN') },
                  { key: 'sold', header: 'Items sold', numeric: true, render: (s) => rupees(s.sold) },
                  { key: 'refunds', header: 'Refunds', numeric: true, className: 'adm-hide-phone', render: (s) => rupees(s.refunds) },
                  { key: 'commission', header: 'Commission', numeric: true, className: 'adm-hide-phone', render: (s) => money(s.commission) },
                  { key: 'amount', header: 'Amount', numeric: true, className: 'adm-key', render: (s) => money(s.amount) },
                ]} />
              </Card>
            )}
            <Card as="section" aria-label="Orders and refunds" flush>
              <div className="adm-card-tabs"><Tabs aria-label="Orders and refunds" value={list} onChange={setList} items={[{ value: 'orders', label: 'Orders', count: p.orders.length }, { value: 'refunds', label: 'Refunds', count: p.refundList.length }]} /></div>
              {list === 'orders' ? (
                <PagedTable
                  key={`${p.id}-orders`} caption="Orders in this payout" rows={p.orders} rowKey={(o) => o.id} empty={{ art: 'no-orders', title: 'No orders this week', text: 'Only delivered orders count.' }}
                  columns={[{ key: 'id', header: 'Order', strong: true, render: (o) => order(o.id) }, ...storeCol, { key: 'at', header: 'Delivered', render: (o) => <span className="u-muted">{ago(o.deliveredAt, now)}</span> }, { key: 'items', header: 'Items sold', numeric: true, className: 'adm-key', render: (o) => rupees(o.items) }]}
                />
              ) : (
                <PagedTable
                  key={`${p.id}-refunds`} caption="Refunds taken off" rows={p.refundList} rowKey={(o) => `${o.orderId}-${o.at}`} empty={{ art: 'all-done', title: 'No refunds this week' }}
                  columns={[{ key: 'id', header: 'Order', strong: true, render: (o) => order(o.orderId) }, ...storeCol, { key: 'at', header: 'Refunded', render: (o) => <span className="u-muted">{ago(o.at, now)}{o.late && <> <Badge tone="outline">Earlier week</Badge></>}</span> }, { key: 'items', header: 'Taken off', numeric: true, className: 'adm-key', render: (o) => rupees(o.items) }]}
                />
              )}
            </Card>
          </div>
          <div className="adm-stack">
            <Card as="section" title="Payment" titleAs="h2">
              <DescriptionList items={[
                ...(p.paid ? [{ term: 'Paid on', detail: dayText(p.paid.on) }, { term: 'Bank reference', detail: p.paid.ref }, { term: 'Paid by', detail: p.paid.by }] : [{ term: 'Due', detail: <span className={cx(p.status === 'overdue' && 'adm-bad')}>{dayText(new Date(p.due + 12 * 3_600_000).toISOString().slice(0, 10))}</span> }]),
                { term: 'Account name', detail: p.partner.bank.holder || 'Not added' },
                { term: 'Account number', detail: maskAccount(p.partner.bank.account) },
                { term: 'IFSC', detail: p.partner.bank.ifsc || <span className="adm-bad">Not added</span> },
                { term: 'Payout number', detail: p.id },
              ]} />
            </Card>
            {others.length > 0 && (
              <Card as="section" title="Other weeks" titleAs="h2" flush>
                <Table caption="Other payouts of this owner" wrap="flush" rows={others} rowKey="id" columns={[
                  { key: 'week', header: 'Week', strong: true, render: (x) => <Link to={`/payouts/${x.id}`}>{weekText(x.week)}</Link> },
                  { key: 'amount', header: 'Amount', numeric: true, render: (x) => money(x.amount) },
                  { key: 'status', header: 'Status', render: (x) => <PayoutStatusTag payout={x} /> },
                ]} />
              </Card>
            )}
            {p.events.length > 0 && <Card as="section" title="History" titleAs="h2"><ol className="adm-history">{[...p.events].reverse().map((e, i) => <li key={i}><strong>{e.label}</strong><span>{e.by}, {ago(e.at, now)}</span></li>)}</ol></Card>}
          </div>
        </div>
      </div>
      {dialogs}
    </Screen>
  );
}
