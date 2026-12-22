import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Ban, Lock, Mail, MapPin, Phone, RotateCcw, Send, ShieldCheck, UserPlus, UserX } from 'lucide-react';
import { Alert, Avatar, Badge, Button, Checkbox, DescriptionList, Drawer, Field, Input, List, ListItem, Person, RadioGroup, rupees, Status, useToast } from '@/zapkart';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { differs, useUnsavedPanel } from '@admin/components/Unsaved';
import { OrderStatusTag, ReplacementTag } from '@admin/components/Order';
import { TicketRows } from '@admin/components/Ticket';
import { ResourceTable } from '@admin/components/ResourceTable';
import { Screen } from '@admin/components/Screen';
import { ago } from '@admin/data/clock';
import { orderTotal, staffStatusInfo } from '@admin/data/rules';
import type { Customer, Staff as StaffMember } from '@admin/data/types';
import type { Role } from '@admin/access/permissions';
import { ApiError } from '@/api/client';
import { inviteStaff, resendInvite, updateStaff, useFailure, useTeam, type RoleRow, type StaffRow } from '@admin/api/access';
import { blockCustomer, listCustomers } from '@admin/api/customers';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

/** Opens a record from the address bar, so search results and links land on it. */
function useOpen() {
  const [params, setParams] = useSearchParams();
  return [params.get('open'), (id: string | null) => setParams(id ? { open: id } : {}, { replace: true })] as const;
}

/* --------------------------------------------------------------- Customers */

export function Shoppers() {
  const { customers: known, orders, products, settings, replaceCustomers, putCustomer, tickets } = useAdmin();
  const customers = known.filter((c) => c.totals);
  const now = useNow();
  const { can } = useSession();
  const { toast } = useToast();
  const failure = useFailure();
  const go = useNavigate();
  const [open, setOpen] = useOpen();
  const [ask, setAsk] = useState(false);
  const picked = customers.find((c) => c.id === open);
  const mine = (c: Customer) => orders.filter((o) => o.customerId === c.id);
  const theirTickets = tickets.filter((t) => t.customerId === picked?.id);
  const contact = can('customers.contact');
  const spend = (c: Customer) => c.totals?.spent ?? 0;
  const count = (c: Customer) => c.totals?.orders ?? 0;
  // New sign-ups and orders since the admin was opened
  useEffect(() => { listCustomers().then(replaceCustomers, () => undefined); }, [replaceCustomers]);
  const newThisMonth = new Date(now);
  newThisMonth.setDate(1);
  newThisMonth.setHours(0, 0, 0, 0);
  const block = async (c: Customer, blocked: boolean) => {
    try {
      putCustomer(await blockCustomer(c.id, blocked));
      toast(blocked ? { title: `${c.name} is blocked`, tone: 'info' } : { title: `${c.name} can order again` });
    } catch (error) { const text = failure(error); if (text) toast({ title: 'Not changed', text, tone: 'danger' }); }
  };
  return (
    <Screen title="Shoppers" needs="customers.view">
      <ResourceTable
        uses={[contact]} label="Shoppers" noun="shoppers" rows={customers} rowKey={(c) => c.id} onRowClick={(c) => setOpen(c.id)} defaultSort={{ key: 'spend', direction: 'desc' }} empty={{ art: 'no-team', title: 'No shoppers yet', text: 'People show up here after they sign up on the website.' }}
        search={{ placeholder: contact ? 'Search by name, phone or email' : 'Search by name', text: (c) => `${c.name} ${c.area} ${contact ? `${c.phone} ${c.email}` : ''}` }}
        filters={[{ id: 'area', label: 'Area', options: [...new Set(customers.map((c) => c.area).filter(Boolean))].sort().map((a) => ({ value: a, label: a })), test: (c, v) => c.area === v }, { id: 'state', label: 'Status', options: [{ value: 'blocked', label: 'Blocked' }, { value: 'new', label: 'New this month' }], test: (c, v) => (v === 'blocked' ? !!c.blocked : (c.joinedAt ?? 0) >= newThisMonth.getTime()) }]}
        columns={[
          { key: 'name', header: 'Shopper', width: '30%', sortable: true, render: (c) => <Person name={c.name} meta={contact ? c.phone : c.area || undefined} /> },
          { key: 'area', header: 'Area', hide: 'tablet', sortable: true },
          { key: 'orders', header: 'Orders', className: 'adm-col-num', numeric: true, sortable: true, sortValue: count, render: count },
          { key: 'spend', header: 'Spent', numeric: true, className: 'adm-key', sortable: true, sortValue: spend, render: (c) => rupees(spend(c)), hide: 'phone' },
          { key: 'joined', header: 'Joined', hide: 'tablet', sortable: true, sortValue: (c) => c.joinedAt },
          { key: 'state', header: '', srHeader: 'Status', width: 112, className: 'adm-col-num', render: (c) => c.blocked && <Badge tone="danger">Blocked</Badge> },
        ]}
      />
      <Drawer open={!!picked} onClose={() => setOpen(null)} title={picked?.name} leading={picked && <Person name={picked.name} label="" size="sm" />}
        footer={picked && can('customers.block') && (picked.blocked ? <Button icon={RotateCcw} onClick={() => void block(picked, false)}>Unblock shopper</Button> : <Button variant="danger-ghost" icon={Ban} onClick={() => setAsk(true)}>Block shopper</Button>)}>
        {picked && (
          <div className="adm-drawer">
            {picked.blocked && <Alert tone="danger" title="Blocked" text="This shopper can’t place orders." />}
            {contact ? <ul className="adm-facts"><li><Phone aria-hidden />{picked.phone}</li><li><Mail aria-hidden />{picked.email}</li>{picked.address && <li><MapPin aria-hidden />{picked.address}</li>}</ul> : <ul className="adm-facts"><li><Lock aria-hidden />Your role can’t see contact details.</li></ul>}
            <DescriptionList items={[{ term: 'Orders', detail: count(picked) }, { term: 'Spent', detail: rupees(spend(picked)) }, { term: 'Joined', detail: picked.joined }]} />
            {can('tickets.view') && theirTickets.length > 0 && <div><h3 className="adm-sub">Support tickets</h3><TicketRows tickets={theirTickets} showShopper={false} /></div>}
            <div><h3 className="adm-sub">Recent orders</h3>
            {mine(picked).length === 0 ? <p className="u-muted">No recent orders.</p> : <List className="adm-links" value="" onChange={(id) => go(`/orders/${id}`)}>{mine(picked).map((o) => <ListItem key={o.id} value={o.id} title={o.id} sub={`${o.replaces ? 'Free' : rupees(orderTotal(o, products, settings).total)}, ${ago(o.placedAt, now).toLowerCase()}`} meta={<>{o.replaces && <ReplacementTag />}<OrderStatusTag status={o.status} /></>} />)}</List>}</div>
          </div>
        )}
      </Drawer>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} icon={Ban} title={`Block ${picked?.name}?`} confirm="Block shopper" text="They can log in but can’t place orders. You can unblock them any time." onConfirm={() => { if (picked) void block(picked, true); }} />
    </Screen>
  );
}

/* ------------------------------------------------------------------- Staff */

/** Roles this person may hand out: never above their own permissions, super admin only by a super admin. */
function givable(roles: RoleRow[], me: Role) {
  return roles.filter((r) => (me.scope === 'all' || (r.scope === 'store' && r.id !== me.id && r.id !== 'store-owner'))
    && (r.id !== 'super-admin' || me.id === 'super-admin')
    && r.permissions.every((p) => me.permissions.includes(p)));
}

export function Staff() {
  // People and roles come from the API. Stores are still sample data until the Stores phase
  const { roles, staff, loading, failed, reload } = useTeam();
  const { can, role, user, storeId } = useSession();
  const { toast } = useToast();
  const failure = useFailure();
  const [open, setOpen] = useOpen();
  const [invite, setInvite] = useState(false);
  const [off, setOff] = useState(false);
  const rows = storeId === 'all' ? staff : staff.filter((s) => s.storeIds.includes(storeId));
  const picked = rows.find((s) => s.id === open);
  const roleOf = (s: StaffMember) => roles.find((r) => r.id === s.roleId);
  const place = (s: StaffRow) => (roleOf(s)?.scope === 'all' ? 'All stores' : s.storeNames.join(', ') || 'No store');
  // A manager can look after people below them, never themselves or another manager
  const mayEdit = (s: StaffMember) => can('staff.manage') && s.id !== user.id && (role.scope === 'all' || (roleOf(s)?.scope === 'store' && s.roleId !== role.id && s.roleId !== 'store-owner'))
    && (s.roleId !== 'super-admin' || role.id === 'super-admin');
  const turnOff = async () => {
    if (!picked) return;
    try {
      await updateStaff(picked.dbId, { status: 'off' });
      toast({ title: `${picked.name} can’t log in any more`, text: 'They were logged out everywhere.', tone: 'info' });
      setOpen(null);
      void reload();
    } catch (error) { const text = failure(error); if (text) toast({ title: 'Not changed', text, tone: 'danger' }); }
  };
  const inviteButton = <Button variant="primary" icon={UserPlus} onClick={() => setInvite(true)}>Invite person</Button>;
  return (
    <Screen title={role.scope === 'store' ? 'My team' : 'Staff'} needs="staff.view" actions={can('staff.manage') && inviteButton}>
      <ResourceTable
        uses={[roles, user]} label="Staff" noun="people" rows={rows} rowKey={(s) => s.id} onRowClick={(s) => setOpen(s.id)} empty={{ art: 'no-team', title: 'No one here yet', text: 'Invite people and choose what they can do.', actions: can('staff.manage') && inviteButton }}
        source={{ loading, failed, retry: () => void reload() }}
        search={{ placeholder: 'Search by name or email', text: (s) => `${s.name} ${s.email}` }}
        filters={[{ id: 'role', label: 'Role', options: roles.filter((r) => role.scope === 'all' || r.scope === 'store').map((r) => ({ value: r.id, label: r.name })), test: (s, v) => s.roleId === v }, { id: 'status', label: 'Status', options: Object.entries(staffStatusInfo).map(([value, i]) => ({ value, label: i.label })), test: (s, v) => s.status === v }]}
        columns={[
          { key: 'name', header: 'Name', width: '30%', sortable: true, render: (s) => <Person name={s.name} avatar={s.photo && <Avatar name={s.name} src={s.photo} size="md" />} label={s.id === user.id ? `${s.name} (you)` : s.name} meta={s.email} /> },
          { key: 'role', header: 'Role', sortable: true, sortValue: (s) => roleOf(s)?.name, render: (s) => roleOf(s)?.name },
          { key: 'place', header: 'Works at', hide: 'phone', render: (s) => <span className="u-muted">{place(s)}</span> },
          { key: 'status', header: 'Status', hide: 'phone', render: (s) => <Status tone={staffStatusInfo[s.status].tone}>{staffStatusInfo[s.status].label}</Status> },
          { key: 'lastSeen', header: 'Last seen', hide: 'tablet', render: (s) => <span className="u-muted">{s.lastSeen}</span> },
        ]}
      />
      {picked && <StaffDrawer key={picked.id} person={picked} roles={roles} staff={staff} editable={mayEdit(picked)} onClose={() => setOpen(null)} onOff={() => setOff(true)} onSaved={reload} />}
      {invite && <StaffDrawer roles={roles} staff={staff} onClose={() => setInvite(false)} editable onSaved={reload} />}
      <ConfirmDialog open={off} onClose={() => setOff(false)} icon={UserX} title={`Turn off access for ${picked?.name}?`} confirm="Turn off access" text="They are logged out right away. Their past work stays in the activity log." onConfirm={() => void turnOff()} />
    </Screen>
  );
}

interface StaffDrawerProps {
  person?: StaffRow;
  roles: RoleRow[];
  staff: StaffRow[];
  editable: boolean;
  onClose: () => void;
  onOff?: () => void;
  /** Reload the list after a change, so it shows what the server saved. */
  onSaved: () => void;
}

function StaffDrawer({ person, roles, staff, editable, onClose, onOff, onSaved }: StaffDrawerProps) {
  const { role: me, myStores, user } = useSession();
  const { toast } = useToast();
  const failure = useFailure();
  // A store owner's login comes with their business (Stores → Add store), so that role isn't offered here.
  const owner = person?.roleId === 'store-owner';
  const choices = givable(roles, me).filter((r) => r.id !== 'store-owner' || owner);
  const pickable = myStores.filter((s) => s.status !== 'closed' || person?.storeIds.includes(s.id));
  /** Store slugs on screen → database ids for the API. */
  const storeDbIds = (slugs: string[]) => pickable.filter((s) => slugs.includes(s.id) && s.dbId).map((s) => s.dbId!);
  const [d, setD] = useState<StaffMember>(() => person ?? { id: 'new', name: '', email: '', phone: '', roleId: (choices.find((r) => r.id !== 'super-admin') ?? choices[0])?.id ?? '', storeIds: [], status: 'invited', lastSeen: 'Invited today' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const chosen = roles.find((r) => r.id === d.roleId);
  const [start] = useState(d);
  const [askRole, setAskRole] = useState(false);
  const { close, dialog } = useUnsavedPanel(editable && differs(d, start), onClose);
  const set = (p: Partial<StaffMember>) => { setD({ ...d, ...p }); setErrors({}); };

  /** Runs one request, shows its error in the panel, and reloads the list when it worked. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); onSaved(); } catch (error) {
      const text = failure(error);
      if (error instanceof ApiError && error.code === 'EMAIL_TAKEN') setErrors({ email: 'This person already has an account.' });
      else if (text) setErrors({ top: text });
    } finally { setBusy(false); }
  };

  const save = (sure: boolean) => {
    const e: Record<string, string> = {};
    if (d.name.trim().length < 2) e.name = 'Write their full name.';
    if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) e.email = 'Write a full email, like name@zapkart.example.';
    else if (!person && staff.some((s) => s.email.toLowerCase() === d.email.trim().toLowerCase())) e.email = 'This person already has an account.';
    if (!chosen) e.role = 'Choose a role.';
    else if (chosen.scope === 'store' && !d.storeIds.length) e.stores = 'Choose at least one store.';
    setErrors(e);
    if (Object.keys(e).length || !chosen) return;
    if (person && person.status !== 'off' && person.roleId !== d.roleId && !sure) { setAskRole(true); return; }
    void run(async () => {
      if (!person) {
        const { inviteSent } = await inviteStaff({ name: d.name.trim(), email: d.email.trim(), roleId: chosen.dbId, storeIds: chosen.scope === 'store' ? storeDbIds(d.storeIds) : [] });
        toast(inviteSent ? { title: 'Invite sent', text: `${d.name.trim()} gets an email to set a password.` } : { title: 'Invite saved, email not sent', text: 'Open the person and choose “Send again”.', tone: 'danger' });
      } else {
        const storesMoved = chosen.scope === 'store' && differs([...d.storeIds].sort(), [...person.storeIds].sort());
        await updateStaff(person.dbId, { ...(d.name.trim() !== person.name && { name: d.name.trim() }), ...(d.roleId !== person.roleId && { roleId: chosen.dbId }), ...(storesMoved && { storeIds: storeDbIds(d.storeIds) }) });
        toast({ title: 'Changes saved', text: d.name.trim() });
      }
      onClose();
    });
  };
  const turnOn = () => person && void run(async () => {
    await updateStaff(person.dbId, { status: 'active' });
    toast({ title: `${person.name} can log in again` });
    onClose();
  });
  const sendAgain = () => person && void run(async () => {
    const { inviteSent } = await resendInvite(person.dbId);
    toast(inviteSent ? { title: 'Invite sent again', text: person.email } : { title: 'Email not sent', text: 'Try again in a minute.', tone: 'danger' });
  });
  const changed = !person || differs(d, start);
  return (
    <><Drawer open onClose={close} title={person?.name ?? 'Invite person'} leading={person && <Person name={person.name} label="" size="sm" />}
      footer={editable ? <><Button variant="primary" icon={person ? undefined : Send} loading={busy} disabled={!changed} onClick={() => save(false)}>{person ? 'Save changes' : 'Send invite'}</Button>
        {person?.status === 'active' && onOff && <Button variant="danger-ghost" disabled={busy} onClick={onOff}>Turn off access</Button>}
        {person?.status === 'off' && <Button disabled={busy} onClick={turnOn}>Turn on access</Button>}
        {person?.status === 'invited' && <Button disabled={busy} onClick={sendAgain}>Send again</Button>}</> : undefined}>
      <fieldset className="adm-form adm-drawer" disabled={!editable}>
        {errors.top && <Alert tone="danger" title={errors.top} />}
        {person && !editable && <Alert tone="neutral" title={person.id === user.id ? 'This is you' : 'You can’t change this person'} text={person.id === user.id ? 'Someone else has to change your role or store.' : 'Ask a super admin.'} />}
        <Field label="Name" required error={errors.name}><Input value={d.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Work email" required error={errors.email}><Input type="email" value={d.email} disabled={!!person} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Role" group error={errors.role}><RadioGroup value={d.roleId} onChange={(roleId) => set({ roleId })} options={(editable ? choices : roles.filter((r) => r.id === d.roleId)).map((r) => ({ value: r.id, label: r.name, description: r.description }))} disabled={!editable} /></Field>
        {chosen?.scope === 'store' ? (
          <Field label="Works at" group error={errors.stores} hint={owner ? 'A store owner works at every store of their business.' : undefined}>
            {pickable.length === 0 ? <p className="u-muted">No stores yet. Add a store first.</p> : (
              <div className="adm-checks">{pickable.map((s) => <Checkbox key={s.id} label={s.name} checked={d.storeIds.includes(s.id)} disabled={owner} onChange={(e) => set({ storeIds: e.target.checked ? [...d.storeIds, s.id] : d.storeIds.filter((x) => x !== s.id) })} />)}</div>
            )}
          </Field>
        ) : <p className="adm-result"><ShieldCheck aria-hidden />This role works across every store.</p>}
      </fieldset>
    </Drawer>
      <ConfirmDialog open={askRole} onClose={() => setAskRole(false)} icon={ShieldCheck} danger={false} title={`Give ${person?.name} the ${chosen?.name} role?`} confirm="Change role" cancel="Go back" text="What they can see and do changes right away." onConfirm={() => save(true)} />
      {dialog}</>
  );
}
