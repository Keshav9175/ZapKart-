import { Link, useNavigate } from 'react-router';
import { Bike, Boxes, CircleSlash, ClipboardCheck, Clock3, EyeOff, Headset, IndianRupee, PackageX, ReceiptText, RotateCcw, TriangleAlert } from 'lucide-react';
import { Avatar, BarList, Button, ButtonLink, Card, ColumnChart, Delta, List, ListItem, plural, rupees, Stat, StatRow, Table, type StatProps } from '@/zapkart';
import { AdvanceButton, OrderAge, OrderStatusTag, PaymentTag } from '@admin/components/Order';
import { Attention } from '@admin/components/Attention';
import { ProductCell, StockDialog, StockLevel, StockTag, type StockTarget } from '@admin/components/Stock';
import { Screen } from '@admin/components/Screen';
import { State } from '@admin/components/States';
import { StoreStatusTag, StoreSwitch } from '@admin/components/Store';
import { isActive, isLate, isRunning, isSaleToday, itemCount, lineInfo, orderTotal, stockLevel } from '@admin/data/rules';
import { isReplyLate, urgency, waitingFix } from '@admin/data/support';
import { useMyTickets } from '@admin/state/tickets';
import { TicketCard } from '@admin/components/Ticket';
import type { Order } from '@admin/data/types';
import { change, useStoreTotals } from '@admin/state/metrics';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { useState } from 'react';


/** Orders of the stores in view. */
function useMyOrders() {
  const { orders } = useAdmin();
  const { shownStores } = useSession();
  const ids = shownStores.map((s) => s.id);
  return orders.filter((o) => ids.includes(o.storeId));
}

const percent = (value: number, before: number, moreIsGood = true): StatProps['delta'] => {
  const c = change(value, before);
  return <Delta meaning={c === 0 ? 'flat' : c > 0 === moreIsGood ? 'good' : 'bad'} direction={c === 0 ? 'none' : c > 0 ? 'up' : 'down'}>{Math.abs(c)}%</Delta>;
};

function SalesStats() {
  const { settings } = useAdmin();
  const now = useNow();
  const { shownStores } = useSession();
  const t = useStoreTotals(shownStores.map((s) => s.id));
  const active = useMyOrders().filter(isActive);
  const late = active.filter((o) => isLate(o, now, settings)).length;
  const zero = t.orders === 0;
  return (
    <StatRow>
      <Stat label="Orders today" icon={ReceiptText} value={zero ? 0 : t.orders} delta={!zero && t.before.orders > 0 && percent(t.orders, t.before.orders)} foot={zero ? 'No orders yet' : 'vs last Tuesday by now'} />
      <Stat label="Sales today" icon={IndianRupee} value={rupees(zero ? 0 : t.sales)} delta={!zero && t.before.sales > 0 && percent(t.sales, t.before.sales)} foot={zero ? 'No sales yet' : 'vs last Tuesday by now'} />
      <Stat label="Average delivery" icon={Clock3} value={zero ? '–' : t.minutes ?? '–'} unit={zero || !t.minutes ? undefined : 'min'} foot={`Target ${settings.deliverWithin} min`} />
      <Stat label="Waiting now" icon={Boxes} value={active.length} foot={late ? <span className="adm-bad">{late} late</span> : 'None late'} />
    </StatRow>
  );
}

function HourlyOrders() {
  const { shownStores } = useSession();
  const { perHour } = useStoreTotals(shownStores.map((s) => s.id));
  const name = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
  return (
    <Card as="section" title="Orders by hour" titleAs="h2">
      {perHour.every((h) => h.orders === 0) ? <State art="no-data" title="No orders yet today" text="The chart fills up as orders come in." />
        : <ColumnChart aria-label="Orders by hour today" height={160} color="primary" format={(n) => plural(n, 'order')} data={perHour.map((h, i) => ({ label: name(h.hour), value: h.orders, muted: i === perHour.length - 1 }))} />}
    </Card>
  );
}

function StoresToday() {
  const { products, settings } = useAdmin();
  const now = useNow();
  const orders = useMyOrders();
  const { shownStores } = useSession();
  const go = useNavigate();
  const rows = shownStores.filter((s) => s.status !== 'closed').map((store) => {
    const mine = orders.filter((o) => o.storeId === store.id);
    const good = mine.filter((o) => o.status !== 'cancelled' && isSaleToday(o, now));
    return { store, orders: good.length, sales: good.reduce((n, o) => n + orderTotal(o, products, settings).total, 0), waiting: mine.filter(isActive).length, late: mine.filter((o) => isLate(o, now, settings)).length };
  });
  return (
    <Card as="section" title="Stores today" titleAs="h2" flush actions={<ButtonLink as={Link} to="/stores" variant="ghost" size="sm">See all stores</ButtonLink>}>
      <Table caption="Stores today" wrap="flush" rows={rows} rowKey={(r) => r.store.id} onRowClick={(r) => go(`/stores/${r.store.id}`)} defaultSort={{ key: 'orders', direction: 'desc' }}
        columns={[
          { key: 'name', header: 'Store', strong: true, render: (r) => r.store.name },
          { key: 'status', header: 'Status', render: (r) => <StoreStatusTag store={r.store} />, className: 'adm-hide-phone' },
          { key: 'orders', header: 'Orders', numeric: true, sortable: true },
          { key: 'sales', header: 'Sales', numeric: true, sortable: true, className: 'adm-key', render: (r) => rupees(r.sales) },
          { key: 'waiting', header: 'Waiting', numeric: true, sortable: true, className: 'adm-hide-phone' },
          { key: 'late', header: 'Late', numeric: true, sortable: true, render: (r) => <span className={r.late ? 'adm-bad' : 'u-muted'}>{r.late}</span> },
        ]} />
    </Card>
  );
}

function BestSellers() {
  const { products } = useAdmin();
  const now = useNow();
  const orders = useMyOrders();
  const sold = new Map<string, number>();
  orders.filter((o) => o.status !== 'cancelled' && isSaleToday(o, now)).forEach((o) => o.lines.forEach((l) => sold.set(l.productId, (sold.get(l.productId) ?? 0) + l.quantity)));
  const top = [...sold].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <Card as="section" title="Best sellers today" titleAs="h2">
      {top.length ? <BarList color="primary" data={top.map(([id, value]) => ({ label: products.find((p) => p.id === id)?.name ?? id, value }))} format={(n) => `${n} sold`} /> : <State art="no-data" title="Nothing sold yet" text="Your best sellers show up after the first orders." />}
    </Card>
  );
}

function Team() {
  const { staff, roles } = useAdmin();
  const { shownStores, can } = useSession();
  const team = staff.filter((s) => s.status === 'active' && s.storeIds.some((id) => shownStores.some((x) => x.id === id))).slice(0, 6);
  if (!can('staff.view')) return null;
  return (
    <Card as="section" title="Team" titleAs="h2" flush actions={<ButtonLink as={Link} to="/staff" variant="ghost" size="sm">See team</ButtonLink>}>
      {team.length === 0 ? <State art="no-team" title="No team yet" text="Invite people from the Staff page." /> : <List>{team.map((s) => <ListItem key={s.id} leading={<Avatar name={s.name} src={s.photo} size="md" />} title={s.name} sub={roles.find((r) => r.id === s.roleId)?.name} meta={<span className="u-muted">{s.lastSeen}</span>} />)}</List>}
    </Card>
  );
}

/** Orders of a kind, as short rows that open the order. */
function OrderRows({ title, orders, empty, payment }: { title: string; orders: Order[]; empty: { title: string; text: string }; payment?: boolean }) {
  const { customers, stores } = useAdmin();
  const { shownStores } = useSession();
  const go = useNavigate();
  return (
    <Card as="section" title={title} titleAs="h2" flush actions={<ButtonLink as={Link} to="/orders" variant="ghost" size="sm">See all orders</ButtonLink>}>
      {orders.length === 0 ? <State art="all-done" {...empty} /> : (
        <List className="adm-links" value="" onChange={(id) => go(`/orders/${id}`)}>
          {orders.slice(0, 6).map((o) => (
            <ListItem key={o.id} value={o.id} title={<span className="u-num">{o.id}</span>} sub={[customers.find((c) => c.id === o.customerId)?.name, plural(itemCount(o), 'item'), shownStores.length > 1 && stores.find((s) => s.id === o.storeId)?.name].filter(Boolean).join(' · ')}
              meta={<>{payment ? <PaymentTag order={o} /> : <OrderStatusTag status={o.status} />}<OrderAge order={o} /><AdvanceButton order={o} size="sm" variant={o.status === 'placed' ? 'primary' : 'secondary'} /></>} />
          ))}
        </List>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------ Role layouts */

function NetworkHome() {
  return <><SalesStats /><div className="adm-two"><StoresToday /><Attention /></div><div className="adm-two"><HourlyOrders /><BestSellers /></div></>;
}

function StoreHome() {
  const orders = useMyOrders().filter((o) => o.status === 'placed' || o.status === 'accepted').sort((a, b) => a.placedAt - b.placedAt);
  return (
    <>
      <SalesStats />
      <div className="adm-two"><OrderRows title="Accept and pack" orders={orders} empty={{ title: 'All orders are packed', text: 'New orders show up here by themselves.' }} /><Attention /></div>
      <div className="adm-two"><HourlyOrders /><Team /></div>
    </>
  );
}

function PackingHome() {
  const { products, customers } = useAdmin();
  const { user } = useSession();
  const orders = useMyOrders();
  const queue = orders.filter((o) => o.status === 'placed' || o.status === 'accepted').sort((a, b) => a.placedAt - b.placedAt);
  const [next, ...rest] = queue;
  const today = new Date(useNow()).setHours(0, 0, 0, 0);
  const packed = orders.filter((o) => o.events.some((e) => e.label === 'Packed' && e.by === user.name && e.at >= today)).length;
  return (
    <div className="adm-two">
      {next ? (
        <Card as="section" className="adm-next" title={`Next: ${next.id}`} titleAs="h2" actions={<OrderAge order={next} />}
          footer={<><ButtonLink as={Link} to={`/orders/${next.id}`} size="lg">Open order</ButtonLink><AdvanceButton order={next} size="lg" variant="primary" className="adm-grow" /></>}>
          <p className="u-muted">{customers.find((c) => c.id === next.customerId)?.name}, {plural(itemCount(next), 'item')}</p>
          {next.note && <p className="adm-note">{next.note}</p>}
          <ul className="adm-pick">{lineInfo(next, products).map((l) => <li key={l.productId}><ProductCell size="lg" product={l.product} meta={l.pack.label} /><strong className="adm-qty">× {l.quantity}</strong></li>)}</ul>
        </Card>
      ) : <div className="mn-card"><State art="all-done" title="Everything is packed" text="Take a breath. New orders show up here by themselves." /></div>}
      <div className="adm-stack">
        <StatRow><Stat label="You packed today" icon={ClipboardCheck} value={packed} /><Stat label="In the queue" icon={Boxes} value={queue.length} /></StatRow>
        <OrderRows title="After this" orders={rest} empty={{ title: 'No more orders', text: 'This is the last one for now.' }} />
      </div>
    </div>
  );
}

function StockHome() {
  const { inventory, products, stores } = useAdmin();
  const { shownStores, can } = useSession();
  const [target, setTarget] = useState<StockTarget | null>(null);
  const all = shownStores.flatMap((s) => Object.entries(inventory[s.id] ?? {}).flatMap(([sku, record]) => {
    const [pid, kid] = sku.split('/');
    const product = products.find((p) => p.id === pid);
    const pack = product?.packs.find((k) => k.id === kid);
    return product && pack ? [{ storeId: s.id, sku, record, product, pack }] : [];
  }));
  const of = (l: string) => all.filter((r) => stockLevel(r.record) === l);
  const refill = [...of('out'), ...of('low').sort((a, b) => a.record.stock - b.record.stock)];
  return (
    <>
      <StatRow>
        <Stat label="Out of stock" icon={PackageX} value={of('out').length} foot="Shoppers can’t buy these" />
        <Stat label="Running low" icon={TriangleAlert} value={of('low').length} foot="At or under the alert level" />
        <Stat label="Hidden" icon={EyeOff} value={of('hidden').length} foot="Turned off by the store" />
      </StatRow>
      <Card as="section" title="Refill first" titleAs="h2" flush actions={<ButtonLink as={Link} to="/inventory" variant="ghost" size="sm">See all stock</ButtonLink>}>
        {refill.length === 0 ? <State art="all-done" title="Shelves are full" text="Products that run low show up here." /> : (
          <Table caption="Refill first" wrap="flush" rows={refill.slice(0, 10)} rowKey={(r) => r.storeId + r.sku}
            columns={[
              { key: 'p', header: 'Product', render: (r) => <ProductCell product={r.product} meta={[r.pack.label, shownStores.length > 1 && stores.find((s) => s.id === r.storeId)?.name].filter(Boolean).join(' · ')} /> },
              { key: 's', header: 'Status', render: (r) => <StockTag record={r.record} />, className: 'adm-hide-phone' },
              { key: 'l', header: 'Left', render: (r) => <StockLevel record={r.record} /> },
              { key: 'a', header: '', srHeader: 'Action', shrink: true, render: (r) => can('inventory.adjust') && <Button size="sm" onClick={() => setTarget(r)}>Update</Button> },
            ]} />
        )}
      </Card>
      <StockDialog target={target} onClose={() => setTarget(null)} />
    </>
  );
}

function CatalogHome() {
  const { products, inventory, stores } = useAdmin();
  const go = useNavigate();
  const list = products.filter((p) => p.status !== 'archived');
  const noPhoto = list.filter((p) => !p.image);
  const drafts = list.filter((p) => p.status === 'draft');
  // Only stores that sell: one still being set up has empty shelves by design. With one store, sold out there is enough.
  const shelves = stores.filter((s) => isRunning(s) && inventory[s.id]).map((s) => inventory[s.id]);
  const gone = list.filter((p) => p.status === 'live' && shelves.length > 0 && shelves.filter((shelf) => p.packs.every((k) => !shelf[`${p.id}/${k.id}`]?.stock)).length >= Math.min(2, shelves.length));
  const block = (title: string, rows: typeof list, empty: string) => (
    <Card as="section" title={title} titleAs="h2" flush>
      {rows.length === 0 ? <State art="all-done" title={empty} /> : <List className="adm-links" value="" onChange={(id) => go(`/products/${id}`)}>{rows.slice(0, 6).map((p) => <ListItem key={p.id} value={p.id} title={<ProductCell product={p} meta={p.subcategory} />} meta={<span className="u-muted u-num">{rupees(p.packs[0].price)}</span>} />)}</List>}
    </Card>
  );
  return (
    <>
      <StatRow><Stat label="On sale" icon={Boxes} value={list.length - drafts.length} /><Stat label="Without a photo" icon={CircleSlash} value={noPhoto.length} /><Stat label="Drafts" icon={ClipboardCheck} value={drafts.length} /></StatRow>
      <div className="adm-two">{block('Add a photo', noPhoto, 'Every product has a photo')}<div className="adm-stack">{block('Finish these drafts', drafts, 'No drafts left')}{gone.length > 0 && block(shelves.length === 1 ? 'Sold out' : 'Sold out in many stores', gone, '')}</div></div>
    </>
  );
}

function SupportHome() {
  const { settings } = useAdmin();
  const { can } = useSession();
  const now = useNow();
  const orders = useMyOrders();
  const tickets = [...useMyTickets()].sort((a, b) => urgency(a, settings) - urgency(b, settings));
  const fresh = tickets.filter((t) => t.status === 'new');
  const late = tickets.filter((t) => isReplyLate(t, now, settings));
  const lateOrders = orders.filter((o) => isLate(o, now, settings));
  const refunds = orders.filter((o) => o.payment.state === 'refund-requested' || waitingFix(o));
  const sees = can('tickets.view');
  return (
    <>
      <StatRow>
        {sees && <><Stat label="New tickets" icon={Headset} value={fresh.length} /><Stat label="Late to reply" icon={Clock3} value={late.length} foot={late.length ? <span className="adm-bad">Answer these first</span> : 'None late'} /></>}
        <Stat label="Refunds waiting" icon={RotateCcw} value={refunds.length} /><Stat label="Late orders" icon={Bike} value={lateOrders.length} />
      </StatRow>
      {sees && <div className="adm-two"><TicketCard title="New tickets" tickets={fresh} empty={{ title: 'No new tickets', text: 'New problems from shoppers show up here.' }} /><TicketCard title="Late to reply" tickets={late} empty={{ title: 'Nobody is waiting too long', text: 'Tickets past the reply time show up here.' }} /></div>}
      <div className="adm-two"><OrderRows title="Refunds waiting" orders={refunds} payment empty={{ title: 'No refunds waiting', text: 'New requests show up here.' }} /><OrderRows title="Late orders" orders={lateOrders} empty={{ title: 'Nothing is late', text: 'Orders past the promised time show up here.' }} /></div>
    </>
  );
}

const layouts = { network: NetworkHome, store: StoreHome, packing: PackingHome, stock: StockHome, catalog: CatalogHome, support: SupportHome };

export default function Home() {
  const { user, role, store } = useSession();
  const now = useNow();
  const Layout = layouts[role.home];
  const hour = new Date(now).getHours();
  return (
    <Screen
      title={`Good ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`}
      badge={store && role.home === 'store' ? <StoreStatusTag store={store} /> : undefined} actions={store && role.home === 'store' ? <StoreSwitch store={store} /> : undefined}
    >
      <div className="adm-stack"><Layout /></div>
    </Screen>
  );
}
