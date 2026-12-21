import { useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { Button, Card, Delta, Person, rupees, SegmentedControl, Stat, StatRow, Table, useToast } from '@/zapkart';
import { ResourceTable } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { State } from '@admin/components/States';
import { TrendChart } from '@admin/components/TrendChart';
import { ago, dayOf } from '@admin/data/clock';
import { history } from '@admin/data/seed';
import { change } from '@admin/state/metrics';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { listActivity, useFailure, useLoad, useRealNow } from '@admin/api/access';
import type { Activity } from '@admin/data/types';

const whole = (n: number) => Math.round(n).toLocaleString('en-IN');
const short = (n: number) => (n >= 100000 ? `₹${Math.round(n / 10000) / 10} L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${Math.round(n)}`);

export function Reports() {
  const { shownStores, can } = useSession();
  const { toast } = useToast();
  const [days, setDays] = useState('7');
  const [measure, setMeasure] = useState('sales');
  const n = Number(days);
  const data = useMemo(() => {
    const stores = shownStores.filter((s) => history[s.id]);
    const sum = (from: number, to: number) => stores.flatMap((s) => history[s.id].slice(from, to)).reduce((t, d) => ({ orders: t.orders + d.orders, sales: t.sales + d.sales, cancelled: t.cancelled + d.cancelled, minutes: t.minutes + d.minutes * d.orders }), { orders: 0, sales: 0, cancelled: 0, minutes: 0 });
    const end = 60;
    const points = Array.from({ length: n }, (_, i) => {
      const [a, b] = [end - n + i, end - 2 * n + i];
      const key = measure as 'sales' | 'orders';
      return { label: dayOf(history[stores[0]?.id]?.[a]?.at ?? 0), value: stores.reduce((t, s) => t + history[s.id][a][key], 0), before: stores.reduce((t, s) => t + history[s.id][b][key], 0) };
    });
    return { stores, now: sum(end - n, end), before: sum(end - 2 * n, end - n), points, perStore: stores.map((s) => { const r = history[s.id].slice(end - n); const orders = r.reduce((t, d) => t + d.orders, 0); return { id: s.id, name: s.name, orders, sales: r.reduce((t, d) => t + d.sales, 0), minutes: r.reduce((t, d) => t + d.minutes * d.orders, 0) / orders, cancelled: r.reduce((t, d) => t + d.cancelled, 0) / orders }; }) };
  }, [shownStores, n, measure]);
  const delta = (a: number, b: number, good = true) => { const c = change(a, b); return <Delta meaning={c === 0 ? 'flat' : c > 0 === good ? 'good' : 'bad'} direction={c === 0 ? 'none' : c > 0 ? 'up' : 'down'}>{Math.abs(c)}%</Delta>; };
  const foot = `vs ${n} days before`;
  const t = data.now; const b = data.before;
  return (
    <Screen
      title="Reports" needs="reports.view"
      actions={<><SegmentedControl aria-label="Period" value={days} onChange={setDays} options={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '30', label: '30 days' }]} />{can('reports.export') && <Button icon={Download} onClick={() => toast({ title: 'Report is ready', text: 'The prototype does not save a real file.', tone: 'info' })}>Download</Button>}</>}
    >
      {data.stores.length === 0 ? <div className="mn-card"><State art="no-data" title="No reports yet" text="Reports start after the first full day of orders." /></div> : (
        <div className="adm-stack">
          <StatRow>
            <Stat label="Sales" value={short(t.sales)} delta={delta(t.sales, b.sales)} foot={foot} /><Stat label="Orders" value={whole(t.orders)} delta={delta(t.orders, b.orders)} foot={foot} />
            <Stat label="Average order" value={rupees(Math.round(t.sales / t.orders))} delta={delta(t.sales / t.orders, b.sales / b.orders)} foot={foot} /><Stat label="Average delivery" value={(t.minutes / t.orders).toFixed(1)} unit="min" delta={delta(t.minutes / t.orders, b.minutes / b.orders, false)} foot={foot} />
          </StatRow>
          <Card as="section" title={measure === 'sales' ? 'Sales per day' : 'Orders per day'} titleAs="h2" actions={<SegmentedControl aria-label="Measure" value={measure} onChange={setMeasure} options={[{ value: 'sales', label: 'Sales' }, { value: 'orders', label: 'Orders' }]} />}>
            <TrendChart label={`${measure} per day`} points={data.points} valueName={`Last ${n} days`} beforeName={`${n} days before`} format={measure === 'sales' ? short : whole} />
          </Card>
          {data.perStore.length > 1 && (
            <Card as="section" title="Stores" titleAs="h2" flush>
              <Table caption="Stores compared" wrap="flush" rows={data.perStore} rowKey="id" defaultSort={{ key: 'sales', direction: 'desc' }} columns={[
                { key: 'name', header: 'Store', strong: true, sortable: true }, { key: 'sales', header: 'Sales', numeric: true, sortable: true, className: 'adm-key', render: (r) => rupees(r.sales) }, { key: 'orders', header: 'Orders', numeric: true, sortable: true, render: (r) => whole(r.orders) },
                { key: 'minutes', header: 'Delivery time', numeric: true, sortable: true, className: 'adm-hide-phone', render: (r) => `${r.minutes.toFixed(1)} min` }, { key: 'cancelled', header: 'Cancelled', numeric: true, sortable: true, className: 'adm-hide-phone', render: (r) => `${(r.cancelled * 100).toFixed(1)}%` },
              ]} />
            </Card>
          )}
        </div>
      )}
    </Screen>
  );
}

const areas = { orders: 'Orders', support: 'Support', inventory: 'Inventory', products: 'Products', offers: 'Offers', payouts: 'Payouts', stores: 'Stores', staff: 'Staff and roles', settings: 'Settings' };

export function ActivityLog() {
  // Entries come from the API (MongoDB), newest first, 100 at a time
  const { storeId } = useSession();
  const { stores } = useAdmin();
  // The log keeps the store's database id: find the store it belongs to
  const storeOf = (a: Activity) => (a.storeId ? stores.find((s) => String(s.dbId) === a.storeId) : undefined);
  const now = useRealNow();
  const failure = useFailure();
  const { toast } = useToast();
  const first = useLoad(() => listActivity());
  const [older, setOlder] = useState<{ items: Activity[]; nextBefore: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const items = [...(first.data?.items ?? []), ...(older?.items ?? [])];
  const nextBefore = older ? older.nextBefore : first.data?.nextBefore ?? null;
  const loadOlder = async () => {
    if (!nextBefore) return;
    setBusy(true);
    try {
      const page = await listActivity(nextBefore);
      setOlder({ items: [...(older?.items ?? []), ...page.items], nextBefore: page.nextBefore });
    } catch (error) { const text = failure(error); if (text) toast({ title: 'Couldn’t load older entries', text, tone: 'danger' }); } finally { setBusy(false); }
  };
  const reload = () => { setOlder(null); void first.reload(); };
  return (
    <Screen title="Activity log" needs="activity.view" width="default" actions={<Button icon={RefreshCw} onClick={reload}>Refresh</Button>}>
      <ResourceTable
        uses={[now, stores]} label="Activity" noun="entries" rows={storeId === 'all' ? items : items.filter((a) => storeOf(a)?.id === storeId)} rowKey={(a) => a.id} empty={{ art: 'no-orders', title: 'Nothing has happened yet', text: 'Changes your team makes show up here.' }}
        source={{ loading: first.loading && !first.data, failed: !!first.error && !first.data, retry: reload }}
        search={{ placeholder: 'Search people or changes', text: (a) => `${a.who} ${a.text}` }} filters={[{ id: 'area', label: 'Area', options: Object.entries(areas).map(([value, label]) => ({ value, label })), test: (a, v) => a.area === v }]}
        columns={[
          { key: 'who', header: 'Who', hide: 'phone', render: (a) => <Person name={a.who} size="sm" /> }, { key: 'text', header: 'What', width: '46%', className: 'adm-wrap adm-read', render: (a) => <><span className="adm-only-phone"><strong>{a.who}</strong> </span>{a.text}</> },
          { key: 'store', header: 'Store', hide: 'tablet', render: (a) => <span className="u-muted">{a.storeId ? storeOf(a)?.name ?? 'Another store' : 'All stores'}</span> }, { key: 'at', header: 'When', align: 'right', render: (a) => <span className="u-muted">{ago(a.at, now)}</span> },
        ]}
      />
      {nextBefore && <div className="adm-more"><Button loading={busy} onClick={() => void loadOlder()}>Load older entries</Button></div>}
    </Screen>
  );
}
