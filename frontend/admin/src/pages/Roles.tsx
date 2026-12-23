import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Copy, Lock, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Alert, AvatarStack, Badge, Button, ButtonLink, Card, Checkbox, ChoiceCard, Field, IconBox, Input, Modal, plural, RadioGroup, Select, Switch, Table, Tabs, useToast } from '@/zapkart';
import { navLabel, visibleNavigation } from '@admin/access/navigation';
import { homeLayouts, modules, togglePermission, type HomeLayout, type Permission, type Role, type Scope } from '@admin/access/permissions';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { differs, useUnsavedPage, useUnsavedPanel } from '@admin/components/Unsaved';
import { Screen } from '@admin/components/Screen';
import { DetailSkeleton, LoadError, NotFound } from '@admin/components/States';
import { useAuth } from '@admin/state/Session';
import { createRole, deleteRole, updateRole, useFailure, useTeam, type RoleRow, type StaffRow } from '@admin/api/access';
import { Check, Minus } from 'lucide-react';

/** Edited permissions by role id, or null while nobody is editing. */
export type AccessDraft = Record<string, Permission[]> | null;
const changedRoles = (roles: Role[], draft: AccessDraft) => roles.filter((r) => draft?.[r.id] && differs([...draft[r.id]].sort(), [...r.permissions].sort()));
export const accessChanged = (roles: Role[], draft: AccessDraft) => changedRoles(roles, draft).length > 0;

/** Roles and people from the API, loaded by Settings and passed down. */
export type Team = ReturnType<typeof useTeam>;

/** The Roles section of Settings. The draft lives in Settings, so it stays while moving between sections. */
export function RoleList({ draft, setDraft, team }: { draft: AccessDraft; setDraft: (next: AccessDraft) => void; team: Team }) {
  const { roles, staff } = team;
  const { check } = useAuth();
  const failure = useFailure();
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const [tab, setTab] = useState(draft ? 'permissions' : 'roles');
  const [ask, setAsk] = useState(false);
  const rows = modules.flatMap((m) => m.permissions.map((p) => ({ ...p, module: m.label })));
  const changed = changedRoles(roles, draft);
  const { close, dialog } = useUnsavedPanel(changed.length > 0, () => setDraft(null));
  const people = staff.filter((s) => s.status !== 'off' && changed.some((r) => r.id === s.roleId)).length;
  const save = async () => {
    setBusy(true);
    const done: string[] = [];
    try {
      // One request per changed role. The server adds any permission another one needs
      for (const r of changed as RoleRow[]) {
        await updateRole(r.dbId, { permissions: draft?.[r.id] ?? r.permissions });
        done.push(r.name);
      }
      toast({ title: 'Permissions saved', text: done.join(', ') });
      setDraft(null);
    } catch (error) {
      const text = failure(error);
      if (text) toast({ title: done.length ? `Saved ${done.join(', ')}, then stopped` : 'Not saved', text, tone: 'danger' });
    } finally {
      setBusy(false);
      void team.reload();
      check(); // my own role may have changed: ask the API what I may do now
    }
  };
  const cell = (r: Role, p: { id: string; label: string }) => {
    const id = p.id as Permission;
    const access = draft?.[r.id] ?? r.permissions;
    const on = access.includes(id);
    if (draft && !r.locked) return <label className="adm-tick"><Checkbox aria-label={`${r.name}: ${p.label}`} checked={on} onChange={(e) => setDraft({ ...draft, [r.id]: togglePermission(access, id, e.target.checked) })} /></label>;
    return on ? <Check className="adm-yes" role="img" aria-label="Yes" /> : <Minus className="adm-no" role="img" aria-label="No" />;
  };
  return (
    <>
      <div className="adm-tabs-row">
        <Tabs aria-label="View" value={tab} onChange={setTab} items={[{ value: 'roles', label: 'Roles', count: roles.length }, { value: 'permissions', label: 'Permissions' }]} />
        {tab === 'roles' ? <ButtonLink as={Link} to="/settings/roles/new" variant="primary" icon={Plus}>Create role</ButtonLink>
          : draft ? <div className="adm-tabs-tools"><Button onClick={close}>Cancel</Button><Button variant="primary" loading={busy} disabled={changed.length === 0} onClick={() => (people ? setAsk(true) : void save())}>Save</Button></div>
          : <Button variant="primary" icon={Pencil} onClick={() => setDraft({})}>Edit permissions</Button>}
      </div>
      {team.failed ? <div className="mn-card"><LoadError what="roles" onRetry={() => void team.reload()} /></div> : !team.ready ? <DetailSkeleton /> : tab === 'roles' ? (
        <div className="adm-store-grid">
          {roles.map((r) => {
            const people = staff.filter((s) => s.roleId === r.id && s.status !== 'off');
            return (
              <article key={r.id} className="mn-card adm-store-card adm-role-card">
                <div className="adm-store-head"><h2><Link to={`/settings/roles/${r.id}`}>{r.name}</Link></h2>{r.locked ? <Badge icon={Lock}>Fixed</Badge> : !r.builtIn && <Badge>Custom</Badge>}</div>
                <p className="u-muted u-m-0">{r.description}</p>
                <div className="adm-role-foot"><span className="u-row">{people.length > 0 && <AvatarStack names={people.map((p) => p.name)} photos={people.map((p) => p.photo)} size="xs" max={3} />}{people.length === 1 ? '1 person' : `${people.length || 'No'} people`}</span><span className="u-muted">{r.scope === 'all' ? 'All stores' : 'Assigned store'}</span></div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mn-card adm-list">
          <Table caption="What each role can do" wrap="flush" density="compact" rows={rows} rowKey="id" groupBy={(r) => r.module}
            columns={[{ key: 'label', header: 'Permission' }, ...roles.map((r) => ({ key: r.id, header: r.name, align: 'center' as const, render: (p: { id: string; label: string }) => cell(r, p) }))]} />
        </div>
      )}
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} icon={ShieldCheck} danger={false} title={`Change what ${plural(people, 'person', 'people')} can do?`} confirm="Save" cancel="Go back" text={`The new permissions start right away for: ${changed.map((r) => r.name).join(', ')}.`} onConfirm={() => void save()} />
      {dialog}
    </>
  );
}

export function RoleEdit() {
  const { id } = useParams();
  const team = useTeam();
  const role = team.roles.find((r) => r.id === id);
  if (team.failed) return <Screen title="Roles" needs="roles.manage" back={{ to: '/settings/roles', label: 'Roles' }}><div className="mn-card"><LoadError what="this role" onRetry={() => void team.reload()} /></div></Screen>;
  if (!team.ready) return <Screen title={id ? 'Role' : 'Create role'} needs="roles.manage" back={{ to: '/settings/roles', label: 'Roles' }}><DetailSkeleton /></Screen>;
  if (id && !role) return <Screen title="Role not found" needs="roles.manage" back={{ to: '/settings/roles', label: 'Roles' }}><NotFound what="role" back="/settings/roles" backLabel="See roles" /></Screen>;
  return <RoleForm key={id ?? 'new'} role={role} roles={team.roles} staff={team.staff} />;
}

function RoleForm({ role, roles, staff }: { role?: RoleRow; roles: RoleRow[]; staff: StaffRow[] }) {
  const { check } = useAuth();
  const failure = useFailure();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const go = useNavigate();
  const [d, setD] = useState<Role>(() => role ?? { id: '', name: '', description: '', scope: 'store', home: 'store', permissions: ['orders.view'] });
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(false);
  const [askSave, setAskSave] = useState(false);
  const [start] = useState(d);
  const { leave, dialog } = useUnsavedPage(differs(d, start));
  const people = staff.filter((s) => s.roleId === role?.id && s.status !== 'off');
  /** Everyone with the role, access off included: the server keeps a role while anyone still has it. */
  const holders = staff.filter((s) => s.roleId === role?.id).length;
  const newAccess = !!role && people.length > 0 && (d.scope !== role.scope || differs([...d.permissions].sort(), [...role.permissions].sort()));
  const locked = !!role?.locked;
  const set = (p: Partial<Role>) => { setD({ ...d, ...p }); setError(''); setProblem(''); };
  /** Runs one request; a refusal from the server (role too high, still in use…) shows at the top. */
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); check(); } catch (e) { const text = failure(e); if (text) setProblem(text); } finally { setBusy(false); }
  };
  const save = (sure: boolean) => {
    const name = d.name.trim();
    if (!name) return setError('Write a name for this role.');
    if (roles.some((r) => r.id !== role?.id && r.name.toLowerCase() === name.toLowerCase())) return setError('A role with this name already exists.');
    if (newAccess && !sure) { setAskSave(true); return; }
    const body = { name, description: d.description.trim(), scope: d.scope, home: d.home, permissions: d.permissions };
    void run(async () => {
      if (role) {
        // Only what changed, so a locked part of a role is never sent
        const change = Object.fromEntries(Object.entries(body).filter(([k, v]) => differs(v, k === 'name' || k === 'description' ? (role[k] ?? '').trim() : role[k as keyof typeof body])));
        if (Object.keys(change).length) await updateRole(role.dbId, change);
      } else await createRole(body);
      toast({ title: role ? 'Role saved' : `${name} created`, text: role && people.length ? `${plural(people.length, 'person', 'people')} will see the change right away.` : undefined });
      leave();
      go('/settings/roles');
    });
  };
  const remove = () => role && void run(async () => {
    await deleteRole(role.dbId);
    toast({ title: 'Role deleted' });
    leave();
    go('/settings/roles');
  });
  const nav = visibleNavigation(d.permissions);
  return (
    <Screen
      title={role?.name ?? 'Create role'} needs="roles.manage" back={{ to: '/settings/roles', label: 'Roles' }} badge={locked && <Badge icon={Lock}>Fixed</Badge>}
      actions={!locked && <>{role && !role.builtIn && <Button variant="danger-ghost" icon={Trash2} onClick={() => setAsk(true)}>Delete role</Button>}<Button variant="primary" loading={busy} onClick={() => save(false)}>{role ? 'Save role' : 'Create role'}</Button></>}
    >
      <div className="adm-two adm-two--side">
        <fieldset className="adm-form adm-stack" disabled={locked}>
          {locked && <Alert tone="neutral" title="Super admin always has full access" text="This keeps at least one person able to fix everything." />}
          {problem && <Alert tone="danger" title={problem} />}
          <Card as="section" title="Basics" titleAs="h2">
            <div className="mn-form-grid">
              <Field label="Name" required error={error}><Input value={d.name} placeholder="Weekend supervisor" onChange={(e) => set({ name: e.target.value })} /></Field>
              {!role && <Field label="Start from"><Select defaultValue="" onChange={(id) => { const r = roles.find((x) => x.id === id); set(r ? { permissions: r.permissions, scope: r.scope, home: r.home } : { permissions: ['orders.view'] }); }} options={[{ value: '', label: 'An empty role' }, ...roles.filter((r) => !r.locked).map((r) => ({ value: r.id, label: r.name }))]} /></Field>}
              <Field label="What this role is for" full={!role}><Input value={d.description} onChange={(e) => set({ description: e.target.value })} /></Field>
              <Field label="Works at" group full><RadioGroup direction="horizontal" value={d.scope} onChange={(v) => set({ scope: v as Scope })} disabled={locked} options={[{ value: 'store', label: 'Only their own stores' }, { value: 'all', label: 'All stores' }]} /></Field>
            </div>
          </Card>
          {modules.map((m) => {
            const on = m.permissions.filter((p) => d.permissions.includes(p.id as Permission)).length;
            return (
              <Card key={m.id} as="section" title={m.label} titleAs="h2" icon={m.icon} actions={<span className="u-muted">{on} of {m.permissions.length}</span>}>
                <div className="adm-switches">{m.permissions.map((p) => <Switch key={p.id} label={p.label} description={p.description} checked={d.permissions.includes(p.id as Permission)} disabled={locked} onChange={(e) => set({ permissions: togglePermission(d.permissions, p.id as Permission, e.target.checked) })} />)}</div>
              </Card>
            );
          })}
        </fieldset>
        <div className="adm-sticky adm-stack">
          <Card as="section" title="Menu they will see" titleAs="h2">
            <div className="adm-nav-preview" aria-live="polite">{nav.map((s) => <div key={s.id}>{s.title && <p>{s.title}</p>}{s.items.map((i) => <span key={i.to}><i.icon aria-hidden />{navLabel(i, d.scope)}</span>)}</div>)}</div>
          </Card>
          <Card as="section" title="Home page" titleAs="h2">
            <fieldset className="adm-form" disabled={locked}><RadioGroup aria-label="Home page" value={d.home} onChange={(v) => set({ home: v as HomeLayout })} disabled={locked}>{homeLayouts.map((h) => <ChoiceCard key={h.value} value={h.value} title={h.label} description={h.description} icon={h.icon} />)}</RadioGroup></fieldset>
          </Card>
        </div>
      </div>
      <Modal open={ask && holders > 0} onClose={() => setAsk(false)} size="sm" icon={<IconBox icon={Copy} size="lg" />} title={`${plural(holders, 'person', 'people')} still ${holders === 1 ? 'has' : 'have'} this role`} description="Give them another role first. Then you can delete this one." footer={<><Button onClick={() => setAsk(false)}>Close</Button><ButtonLink as={Link} to="/staff" variant="primary">Go to staff</ButtonLink></>} />
      <ConfirmDialog open={ask && holders === 0} onClose={() => setAsk(false)} icon={Trash2} title={`Delete ${role?.name}?`} confirm="Delete role" text="No one has this role. This can’t be undone." onConfirm={remove} />
      <ConfirmDialog open={askSave} onClose={() => setAskSave(false)} icon={ShieldCheck} danger={false} title={`Change what ${plural(people.length, 'person', 'people')} can do?`} confirm="Save role" cancel="Go back" text={`Everyone with the ${role?.name} role gets the new access right away.`} onConfirm={() => save(true)} />
      {dialog}
    </Screen>
  );
}
