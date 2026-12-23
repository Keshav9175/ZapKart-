import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Archive, LayoutGrid, Pencil, Plus, RotateCcw, Rocket, Rows3 } from 'lucide-react';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { Alert, Avatar, Badge, Button, ButtonLink, Card, Checklist, DescriptionList, List, ListItem, rupees, SegmentedControl, Stat, StatRow, Tabs, useToast } from '@/zapkart';
import { ResourceTable, type ResourceColumn } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { NotFound, State } from '@admin/components/States';
import { StoreCard, StoreStatusTag, StoreSwitch, useStoreStatus } from '@admin/components/Store';
import { useStoreActions } from '@admin/components/StoreActions';
import { dayText } from '@admin/components/StoreFields';
import { addressText } from '@admin/data/address';
import { clockTime } from '@admin/data/rules';
import { RateText } from '@admin/components/Payout';
import { maskAccount } from '@admin/data/storeForm';
import type { StoreRecord } from '@admin/data/types';
import { useStoreNumbers, useStoreTotals } from '@admin/state/metrics';
import { useTeam } from '@admin/api/access';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

type Tab = 'all' | StoreRecord['status'];
const tabs: [Tab, string][] = [['all', 'All'], ['open', 'Active'], ['paused', 'Inactive'], ['setup', 'Setting up'], ['closed', 'Archived']];
const inTab = (s: StoreRecord, tab: Tab) => (tab === 'all' ? s.status !== 'closed' : s.status === tab);
const nothing: Record<Tab, string> = { all: 'No stores yet', open: 'No active stores', paused: 'No inactive stores', setup: 'No stores being set up', closed: 'No archived stores' };

/** List or cards, remembered on this computer. */
const VIEW_KEY = 'zapkart-admin-stores-view';
const savedView = () => { try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list'; } catch { return 'list'; } };
const saveView = (v: string) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* private window */ } };

/** People with one store go straight to it. Whoever can add stores always gets the list, because Add store is there. */
const skipsList = (myStores: StoreRecord[], mayAdd: boolean) => myStores.length === 1 && !mayAdd;

export default function Stores() {
  const { myStores, can } = useSession();
  return skipsList(myStores, can('stores.create')) ? <StoreView store={myStores[0]} /> : <StoreList />;
}

function StoreList() {
  const { partners, staff } = useAdmin();
  const { shownStores, can } = useSession();
  const go = useNavigate();
  const [tab, setTab] = useState<Tab>('all');
  const [view, setView] = useState<string>(savedView);
  const numbers = useStoreNumbers();
  const { menu, panels } = useStoreActions();
  const owner = (s: StoreRecord) => partners.find((p) => p.id === s.partnerId);
  const manager = (s: StoreRecord) => staff.find((m) => m.roleId === 'store-manager' && m.storeIds.includes(s.id) && m.status !== 'off')?.name ?? '';
  const owners = can('partners.view');
  const add = can('stores.create') && <ButtonLink as={Link} to="/stores/new" variant="primary" icon={Plus}>Add store</ButtonLink>;
  // A store that has not opened yet has no numbers to show
  const num = (key: 'orders' | 'sales' | 'waiting' | 'late' | 'refill', header: string, more: Partial<ResourceColumn<StoreRecord>> = {}): ResourceColumn<StoreRecord> => ({
    key, header, numeric: true, sortable: true, sortValue: (s) => (s.status === 'setup' ? -1 : numbers[s.id][key]),
    render: (s) => {
      const n = numbers[s.id][key];
      return s.status === 'setup' ? <span className="u-muted">–</span> : key === 'sales' ? rupees(n) : key === 'late' ? <span className={n ? 'adm-bad' : 'u-muted'}>{n}</span> : n;
    },
    ...more,
  });
  return (
    <Screen title="Stores" needs="stores.view">
      <div className="adm-tabs-row">
        <Tabs aria-label="Stores" value={tab} onChange={(v) => setTab(v as Tab)} items={tabs.map(([value, label]) => ({ value, label, count: shownStores.filter((s) => inTab(s, value)).length }))} />
        <div className="adm-tabs-tools">
          <SegmentedControl iconOnly aria-label="View" value={view} onChange={(v) => { setView(v); saveView(v); }} options={[{ value: 'list', label: 'List', icon: Rows3 }, { value: 'cards', label: 'Cards', icon: LayoutGrid }]} />
          {add}
        </div>
      </div>
      <ResourceTable
        view={tab} uses={[numbers, partners, shownStores]} label="Stores" noun="stores" rows={shownStores.filter((s) => inTab(s, tab))} rowKey={(s) => s.id} onRowClick={(s) => go(`/stores/${s.id}`)}
        search={{ placeholder: owners ? 'Search by store, owner or PIN code' : 'Search by store or PIN code', text: (s) => `${s.name} ${addressText(s.address)} ${s.pincodes.join(' ')} ${manager(s)} ${owners ? `${owner(s)?.name} ${owner(s)?.owner}` : ''}` }}
        filters={owners ? [{ id: 'owner', label: 'Owner', options: partners.map((p) => ({ value: p.id, label: p.name })), test: (s, v) => s.partnerId === v }] : []}
        columns={[
          { key: 'name', header: 'Store', className: 'adm-col-store', strong: true, sortable: true, width: '16%' },
          ...(owners ? [{ key: 'owner', header: 'Owner', width: '20%', hide: 'tablet' as const, sortable: true, sortValue: (s: StoreRecord) => owner(s)?.name ?? '', render: (s: StoreRecord) => owner(s)?.name }] : []),
          num('orders', 'Orders today', { hide: 'phone' }), num('sales', 'Sales today', { className: 'adm-key' }), num('waiting', 'Waiting now', { hide: 'phone' }), num('late', 'Late', { hide: 'tablet' }), num('refill', 'To refill', { hide: 'tablet' }),
          { key: 'status', header: 'Status', width: 144, className: 'adm-col-tag', render: (s) => <StoreStatusTag store={s} /> },
          { key: 'act', header: '', srHeader: 'Actions', width: 64, className: 'adm-col-more', render: menu },
        ]}
        render={view === 'cards' ? (rows) => <div className="adm-store-grid">{rows.map((s) => <StoreCard key={s.id} store={s} menu={menu(s)} />)}</div> : undefined}
        empty={{ art: 'store-ready', title: nothing[tab], text: tab === 'all' ? 'Add the first store to start selling.' : 'Stores show up here when their status changes.', actions: tab === 'all' && add }}
      />
      {panels}
    </Screen>
  );
}

export function StoreDetail() {
  const { id } = useParams();
  const { myStores } = useSession();
  const store = myStores.find((s) => s.id === id);
  if (!store) return <Screen title="Store not found" needs="stores.view" back={{ to: '/stores', label: 'Stores' }}><NotFound what="store" back="/stores" backLabel="See stores" /></Screen>;
  return <StoreView store={store} />;
}

function StoreView({ store }: { store: StoreRecord }) {
  const { inventory, partners } = useAdmin();
  const { can, myStores } = useSession();
  // Asked for again each time the page opens, so a new invite shows. Empty without staff.view
  const { staff, roles } = useTeam(can('staff.view'));
  const { toast } = useToast();
  const change = useStoreStatus();
  const { ask, bringBack, sendLogin, canSendLogin, panels } = useStoreActions();
  const [opening, setOpening] = useState(false);
  const today = useStoreTotals([store.id]);
  const team = staff.filter((s) => s.storeIds.includes(store.id) && s.status !== 'off');
  const shelf = Object.values(inventory[store.id] ?? {});
  const n = useStoreNumbers()[store.id];
  const owner = can('partners.view') && partners.find((p) => p.id === store.partnerId);
  const archived = store.status === 'closed';
  const setup = store.status === 'setup';
  const ready = { manager: team.some((s) => s.roleId === 'store-manager'), packer: team.some((s) => s.roleId === 'packer'), stock: shelf.some((r) => r.stock > 0) };
  const steps = [{ id: 'address', label: 'Address and delivery area', description: 'Done when the store was created' }, { id: 'manager', label: 'Invite a manager' }, { id: 'packer', label: 'Invite at least one packer' }, { id: 'stock', label: 'Receive the first stock' }];
  return (
    <Screen
      title={store.name} needs="stores.view" badge={<StoreStatusTag store={store} />} back={!skipsList(myStores, can('stores.create')) ? { to: '/stores', label: 'Stores' } : undefined}
      actions={<>{can('stores.create') && (archived ? <Button icon={RotateCcw} onClick={() => bringBack(store)}>Bring back</Button> : <Button variant="danger-ghost" icon={Archive} onClick={() => ask('archive', store)}>Archive</Button>)}{can('stores.edit') && <Button icon={Pencil} onClick={() => ask('edit', store)}>Edit store</Button>}<StoreSwitch store={store} /></>}
    >
      <div className="adm-stack">
        {store.status === 'paused' && <Alert tone="warning" title="Shoppers can’t order from this store right now" text={`Reason: ${store.pauseReason?.toLowerCase()}`} />}
        {archived && <Alert tone="neutral" title="This store is archived" text="Shoppers can’t see it or order from it." />}
        {setup ? (
          <Card as="section" title="Before the first order" titleAs="h2" footer={can('stores.edit') && <Button variant="primary" icon={Rocket} disabled={!ready.manager || !ready.packer || !ready.stock} onClick={() => setOpening(true)}>Make active</Button>}>
            <Checklist items={steps.map((s) => ({ ...s, disabled: true }))} value={['address', ...(ready.manager ? ['manager'] : []), ...(ready.packer ? ['packer'] : []), ...(ready.stock ? ['stock'] : [])]} />
          </Card>
        ) : (
          <StatRow>
            <Stat label="Orders today" value={today.orders} /><Stat label="Sales today" value={rupees(today.sales)} />
            <Stat label="Waiting now" value={n.waiting} /><Stat label="Average delivery" value={today.minutes ?? '–'} unit={today.minutes ? 'min' : undefined} /><Stat label="To refill" value={n.refill} />
          </StatRow>
        )}
        <div className="adm-two">
          <div className="adm-stack">
          <Card as="section" title="Store details" titleAs="h2">
            <DescriptionList items={[{ term: 'Address', detail: addressText(store.address) }, { term: 'Hours', detail: `${clockTime(store.opensAt)} to ${clockTime(store.closesAt)}, every day` }, { term: 'Delivers within', detail: `${store.radiusKm} km` }, { term: 'PIN codes', detail: store.pincodes.join(', ') || 'None yet' }, { term: 'Promised time', detail: `${store.etaMinutes} min` }, { term: 'Phone', detail: store.phone }]} />
          </Card>
          {owner && (
            <Card as="section" title="Owner" titleAs="h2" actions={can('partners.manage') && <>{canSendLogin(store) && <Button size="sm" variant="ghost" onClick={() => void sendLogin(store)}>{owner.login === 'none' ? 'Send login' : 'Send login again'}</Button>}<Button size="sm" variant="ghost" onClick={() => ask('owner', store)}>Edit owner</Button></>}>
              <DescriptionList items={[{ term: 'Business', detail: `${owner.name}, ${owner.kind.toLowerCase()}` }, { term: 'Owner', detail: owner.owner }, { term: 'Login', detail: owner.login === 'none' ? <Badge>No login yet</Badge> : owner.login === 'off' ? <Badge tone="warning">Access off</Badge> : owner.status === 'invited' ? <Badge tone="primary">Invited</Badge> : <Badge tone="success">Active</Badge> }, { term: 'Email', detail: owner.email }, { term: 'Phone', detail: owner.phone }, { term: 'GST number', detail: owner.gst }, { term: 'PAN', detail: owner.pan }, { term: 'Food licence', detail: `${owner.fssai}, until ${dayText(owner.fssaiTill)}` }, { term: 'Bank account', detail: owner.bank.ifsc ? `${maskAccount(owner.bank.account)}, ${owner.bank.ifsc}` : <>{maskAccount(owner.bank.account)}, <span className="adm-bad">IFSC missing</span></> }, { term: 'Commission', detail: <RateText partner={owner} /> }]} />
            </Card>
          )}
          </div>
          {can('staff.view') && <Card as="section" title="Team" titleAs="h2" flush actions={<ButtonLink as={Link} to="/staff" size="sm" variant="ghost">Manage team</ButtonLink>}>
            {team.length === 0 ? <State art="no-team" title="No team yet" text="Invite a manager and a packer to start." /> : <List>{team.map((s) => <ListItem key={s.id} leading={<Avatar name={s.name} src={s.photo} size="md" status={s.onShift ? 'online' : false} />} title={s.name} sub={roles.find((r) => r.id === s.roleId)?.name} meta={<span className="u-muted">{s.status === 'invited' ? 'Invited' : s.onShift ? 'On shift' : ''}</span>} />)}</List>}
          </Card>}
        </div>
      </div>
      <ConfirmDialog open={opening} onClose={() => setOpening(false)} icon={Rocket} danger={false} title={`Make ${store.name} active?`} confirm="Make active" cancel="Not yet" text="Shoppers nearby can see it and place orders right away." onConfirm={() => { void change(store, 'open').then((ok) => ok && toast({ title: `${store.name} is active` })); }} />
      {panels}
    </Screen>
  );
}
