import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Art, Button, DatePicker, DateRange, Field, Kanban, Logo, Page, PageHeader, Person, Select, Status, TimePicker, type ArtName } from '@/zapkart';
import { defaultRoles } from '@admin/access/permissions';
import { Amounts, OrderAge, OrderCard, OrderProblemButtons, OrderStatusTag, OrderSteps, PaymentTag } from '@admin/components/Order';
import { DashboardSkeleton, LoadError, State } from '@admin/components/States';
import { ProductCell, StockLevel, StockTag } from '@admin/components/Stock';
import { StoreCard, StoreStatusTag, StoreSwitch } from '@admin/components/Store';
import { ApprovalAlert, FixRows } from '@admin/components/Refund';
import { ProblemTag, ReplyTime, TicketStatusTag } from '@admin/components/Ticket';
import { LinePicker } from '@admin/components/LinePicker';
import { LimitFields, MomentFields, OfferPreview, OfferStatusTag } from '@admin/components/Offer';
import { PagedTable } from '@admin/components/PagedTable';
import { MissingBankAlert, PayoutStatusTag, PayoutSum } from '@admin/components/Payout';
import { usePayouts } from '@admin/state/payouts';
import { problemTypes } from '@admin/data/support';
import { TrendChart } from '@admin/components/TrendChart';
import { flow, staffStatusInfo } from '@admin/data/rules';
import { useAdmin } from '@admin/state/AdminData';
import { SessionProvider } from '@admin/state/Session';

const arts: ArtName[] = ['all-done', 'empty-shelf', 'no-results', 'no-orders', 'no-data', 'no-team', 'store-ready', 'coming-soon', 'no-access', 'load-error'];
const Part = ({ name, use, children }: { name: string; use: string; children: ReactNode }) => <section className="adm-part"><h2>{name}</h2><p>{use}</p><div className="mn-card adm-part-box">{children}</div></section>;

/** Payouts depend on who is signed in, so this part sits inside the session. */
function PayoutPart() {
  const { partners } = useAdmin();
  const payouts = usePayouts();
  const onePer = payouts.filter((p, i) => payouts.findIndex((x) => x.status === p.status) === i);
  return (
    <Part name="Payout" use="PayoutStatusTag, PayoutSum, MissingBankAlert. Red means late."><div className="adm-row">{onePer.map((p) => <PayoutStatusTag key={p.id} payout={p} />)}</div><PayoutSum payout={payouts.find((p) => p.id === 'PO-1010')!} />{partners.filter((p) => p.id === 'southside').map((p) => <MissingBankAlert key={p.id} partner={p} onAdd={() => {}} />)}</Part>
  );
}

/** Every dashboard component in one place. Not linked from the product. */
export default function Components() {
  const { staff, orders, products, stores, tickets, offers } = useAdmin();
  const active = flow.map((s) => orders.find((o) => o.status === s)!);
  const order = active[1];
  return (
    <SessionProvider user={staff[0]} role={defaultRoles[0]}>
      <Page width="wide">
        <Link to="/" className="adm-logo"><Logo alt="ZapKart" /></Link>
        <PageHeader title="Components" description="Built once from the ZapKart design system and reused on every page." />
        <Part name="Order status" use="OrderStatusTag, PaymentTag, OrderAge. Colour only means status."><div className="adm-row">{[...flow, 'cancelled' as const].map((s) => <OrderStatusTag key={s} status={s} />)}</div><div className="adm-row">{active.map((o) => <OrderAge key={o.id} order={o} />)}<PaymentTag order={order} /></div></Part>
        <Part name="Order steps and actions" use="OrderSteps, OrderProblemButtons. Buttons appear only if the role and the order allow them."><OrderSteps order={order} /><div className="adm-row"><OrderProblemButtons order={order} /></div></Part>
        <Part name="Order card" use="OrderCard, for the board."><Kanban>{active.slice(0, 3).map((o) => <OrderCard key={o.id} order={o} showStore />)}</Kanban></Part>
        <Part name="Ticket" use="TicketStatusTag, ReplyTime, ProblemTag. Red means we are late to reply."><div className="adm-row">{(['new', 'progress', 'waiting', 'solved'] as const).map((s) => <TicketStatusTag key={s} status={s} />)}</div><div className="adm-row">{tickets.slice(0, 6).map((t) => <ReplyTime key={t.id} ticket={t} />)}</div><div className="adm-row">{problemTypes.map((p) => <ProblemTag key={p} problem={p} />)}</div></Part>
        <Part name="Refunds and replacements" use="LinePicker, FixRows, ApprovalAlert. One way to give money or items back, for orders and tickets.">{orders.filter((o) => o.fixes?.some((f) => f.state === 'waiting')).slice(0, 1).map((o) => <div key={o.id} className="adm-stack"><ApprovalAlert order={o} /><LinePicker order={o} value={o.fixes![0].lines} onChange={() => {}} /><FixRows order={o} /></div>)}</Part>
        <Part name="Offer" use="OfferStatusTag, MomentFields, LimitFields, OfferPreview. The preview is the same coupon row as in the website cart."><div className="adm-row">{offers.filter((o) => ['FRESH10', 'NEWYEAR100', 'WEEKEND15', 'PAYDAY50'].includes(o.code)).map((o) => <OfferStatusTag key={o.id} offer={o} />)}</div><div className="mn-form-grid"><MomentFields what="Starts" at={offers[0].startsAt} onChange={() => {}} /><LimitFields value={offers[0]} onChange={() => {}} errors={{}} /></div><OfferPreview offer={offers[0]} /></Part>
        <PayoutPart />
        <Part name="Table inside a card" use="PagedTable. For long lists inside a page, ten rows at a time."><PagedTable caption="Orders" rows={orders} rowKey={(o) => o.id} empty={{ art: 'no-orders', title: 'No orders' }} size={3} columns={[{ key: 'id', header: 'Order', strong: true, render: (o) => o.id }, { key: 'status', header: 'Status', render: (o) => <OrderStatusTag status={o.status} /> }]} /></Part>
        <Part name="Product and stock" use="ProductCell, StockLevel, StockTag. The small line marks the alert level."><div className="adm-row">{[{ stock: 34, reorderAt: 10, hidden: false }, { stock: 6, reorderAt: 10, hidden: false }, { stock: 0, reorderAt: 10, hidden: false }, { stock: 20, reorderAt: 8, hidden: true }].map((r, i) => <span key={i} className="adm-row"><ProductCell product={products[i]} meta={products[i].packs[0].label} /><StockLevel record={r} /><StockTag record={r} /></span>)}</div></Part>
        <Part name="Store" use="StoreCard, StoreStatusTag, StoreSwitch."><div className="adm-store-grid">{stores.slice(0, 3).map((s) => <StoreCard key={s.id} store={s} />)}</div><div className="adm-row">{stores.slice(1, 3).map((s) => <span key={s.id} className="adm-row"><StoreStatusTag store={s} /><StoreSwitch store={s} /></span>)}</div></Part>
        <Part name="People" use="Person and Status from the design system."><div className="adm-row">{staff.slice(0, 3).map((s) => <Person key={s.id} name={s.name} meta={s.email} />)}{Object.values(staffStatusInfo).map((i) => <Status key={i.label} tone={i.tone}>{i.label}</Status>)}</div></Part>
        <Part name="Choose from a list, a date or a time" use="Select, DatePicker, DateRange, TimePicker. Our own lists and calendar, never the browser's.">
          <div className="adm-row adm-fields-demo">
            <Field label="List"><Select options={['Veg', 'Non-veg', 'Not food']} /></Field><Field label="Long list"><Select placeholder="Choose" options={stores.flatMap((s) => s.pincodes)} searchable /></Field>
            <Field label="Date"><DatePicker /></Field><Field label="From and to"><DateRange /></Field><Field label="Time"><TimePicker defaultValue="06:00" /></Field>
          </div>
        </Part>
        <Part name="Trend chart" use="TrendChart. Point at it to read a day, or switch to a table."><TrendChart label="Example" valueName="This week" beforeName="Last week" format={String} points={[42, 51, 47, 60, 58, 71, 66].map((value, i) => ({ label: `${8 + i} Dec`, value, before: value - 6 + (i % 3) * 3 }))} /></Part>
        <Part name="Bill" use="Amounts."><Amounts rows={[['Items', '₹240'], ['Delivery', 'Free'], ['Handling', '₹5']]} total={['Total', '₹245']} /></Part>
        <Part name="States" use="State, LoadError, DashboardSkeleton. One drawing, one sentence, one way forward."><State art="empty-shelf" title="No stock here yet" text="Receive the first delivery to start selling." actions={<Button variant="primary" icon={Plus}>Receive stock</Button>} /><LoadError /><DashboardSkeleton /></Part>
        <Part name="Drawings" use="Art. Only for empty, finished, locked and failed moments."><div className="adm-arts">{arts.map((a) => <figure key={a}><Art name={a} /><figcaption>{a}</figcaption></figure>)}</div></Part>
      </Page>
    </SessionProvider>
  );
}
