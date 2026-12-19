import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { Bell, Clock3, Headset, IndianRupee, KeyRound, ShieldCheck, Upload, UserRound } from 'lucide-react';
import { ConfirmDialog } from '@admin/components/Dialogs';
import { useUnsavedPage } from '@admin/components/Unsaved';
import { Avatar, Button, Card, Field, Input, InputGroup, NavGroup, NavItem, PasswordInput, Skeleton, Switch, cx, useToast, type IconType } from '@/zapkart';
import type { Permission } from '@admin/access/permissions';
import { Screen } from '@admin/components/Screen';
import type { PlatformSettings, Staff } from '@admin/data/types';
import { accessChanged, RoleList, type AccessDraft } from './Roles';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

type SectionId = 'profile' | 'password' | 'fees' | 'orders' | 'support' | 'alerts' | 'roles';
interface Section { id: SectionId; label: string; icon: IconType; needs?: Permission; keys?: (keyof PlatformSettings)[] }

/** Everyone has an account. Platform sections are for people who run every store. */
const groups: { title: string; sections: Section[] }[] = [
  { title: 'Account', sections: [{ id: 'profile', label: 'Profile', icon: UserRound }, { id: 'password', label: 'Password', icon: KeyRound }] },
  {
    title: 'All stores', sections: [
      { id: 'fees', label: 'Fees', icon: IndianRupee, needs: 'settings.manage', keys: ['deliveryFee', 'freeDeliveryFrom', 'handlingFee', 'minimumOrder', 'commission'] },
      { id: 'orders', label: 'Order rules', icon: Clock3, needs: 'settings.manage', keys: ['packWithin', 'deliverWithin', 'cashOnDelivery', 'autoPause'] },
      { id: 'support', label: 'Support', icon: Headset, needs: 'settings.manage', keys: ['replyMoving', 'replyDelivered', 'replyOther', 'refundLimit'] },
      { id: 'alerts', label: 'Alerts', icon: Bell, needs: 'settings.manage', keys: ['alertLate', 'alertStock', 'alertRefund', 'dailyEmail'] },
      { id: 'roles', label: 'Roles', icon: ShieldCheck, needs: 'roles.manage' },
    ],
  },
];
const all = groups.flatMap((g) => g.sections);

/** Saving these changes something for every customer and store, so they ask first. */
const questions: Partial<Record<SectionId, { title: string; text: string }>> = {
  fees: { title: 'Change fees in every store?', text: 'Shoppers see the new amounts on their next order.' },
  orders: { title: 'Change order rules in every store?', text: 'All stores follow the new rules right away.' },
  support: { title: 'Change support rules?', text: 'Reply times change on every open ticket right away.' },
};

type Me = Pick<Staff, 'name' | 'phone' | 'photo'>;

export function Settings() {
  const { section } = useParams();
  const { settings, roles, saveSettings, saveStaff } = useAdmin();
  const { user, role, myStores, can } = useSession();
  const { toast } = useToast();
  // Edits live here, so moving between sections never loses them
  const [edit, setEdit] = useState<Partial<PlatformSettings>>({});
  const [me, setMe] = useState<Partial<Me>>({});
  const [access, setAccess] = useState<AccessDraft>(null);
  const [photoError, setPhotoError] = useState('');
  const [pass, setPass] = useState({ now: '', next: '' });
  const [passError, setPassError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState(false);
  const kept = { ...settings, ...edit }, mine = { ...user, ...me };
  const { dialog } = useUnsavedPage(accessChanged(roles, access) || pass.now !== '' || pass.next !== '' || (Object.keys(edit) as (keyof PlatformSettings)[]).some((k) => kept[k] !== settings[k]) || (Object.keys(me) as (keyof Me)[]).some((k) => mine[k] !== user[k]), /^\/settings(\/[^/]*)?$/);

  const current = all.find((s) => s.id === section);
  if (!current) return <Navigate to="/settings/profile" replace />;

  const d = { ...settings, ...edit };
  const person: Me = { name: user.name, phone: user.phone, photo: user.photo, ...me };
  const changedIn = (s: Section) => (
    s.id === 'profile' ? person.name !== user.name || person.phone !== user.phone || person.photo !== user.photo
      : s.id === 'roles' ? accessChanged(roles, access)
      : s.id === 'password' ? pass.now !== '' || pass.next !== ''
      : !!s.keys?.some((k) => d[k] !== settings[k])
  );

  const errors: Partial<Record<keyof PlatformSettings | 'name' | 'phone', string>> = {
    name: person.name.trim() ? undefined : 'Write your name.',
    phone: person.phone.length === 10 ? undefined : 'Write all 10 digits.',
    freeDeliveryFrom: d.freeDeliveryFrom < d.minimumOrder ? `Must be ₹${d.minimumOrder} or more.` : undefined,
    packWithin: d.packWithin < 1 ? 'Must be at least 1 min.' : undefined,
    replyMoving: d.replyMoving < 1 ? 'Must be at least 1 min.' : undefined, replyDelivered: d.replyDelivered < 1 ? 'Must be at least 1 min.' : undefined, replyOther: d.replyOther < 1 ? 'Must be at least 1 hour.' : undefined,
    deliverWithin: d.deliverWithin <= d.packWithin ? `Must be more than ${d.packWithin} min.` : undefined,
  };
  const wrong = current.id === 'profile' ? !!(errors.name || errors.phone) : current.id === 'password' ? !pass.now || !pass.next : !!current.keys?.some((k) => errors[k]);

  const undo = () => {
    if (current.id === 'profile') { setMe({}); setPhotoError(''); } else if (current.id === 'password') { setPass({ now: '', next: '' }); setPassError(''); } else setEdit((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !current.keys?.includes(k as keyof PlatformSettings))));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (wrong || !changedIn(current)) return;
    if (questions[current.id]) setAsk(true); else save();
  };
  const save = () => {
    if (current.id === 'profile') {
      saveStaff({ ...user, ...person, name: person.name.trim() }, user.name);
      toast({ title: 'Profile saved' });
    } else if (current.id === 'password') {
      const problem = pass.next.length < 8 ? 'Use at least 8 characters.' : pass.next === pass.now ? 'Use a password that is different from the current one.' : '';
      if (problem) { setPassError(problem); return; }
      toast({ title: 'Password changed' });
    } else {
      // Only this section is saved. Edits waiting in other sections stay as they are
      saveSettings({ ...settings, ...Object.fromEntries((current.keys ?? []).map((k) => [k, d[k]])) }, user.name);
      toast({ title: `${current.label} saved` });
    }
    undo();
  };

  const num = (key: 'deliveryFee' | 'freeDeliveryFrom' | 'handlingFee' | 'minimumOrder' | 'packWithin' | 'deliverWithin' | 'replyMoving' | 'replyDelivered' | 'replyOther' | 'refundLimit' | 'commission', label: string, unit: '₹' | 'min' | 'hours' | '%') => (
    <Field label={label} error={errors[key]}>
      <InputGroup inputMode="numeric" value={String(d[key])} {...(unit === '₹' ? { before: '₹' } : { after: unit })} onChange={(e) => setEdit({ ...edit, [key]: Number(e.target.value.replace(/\D/g, '').slice(0, 5)) })} />
    </Field>
  );
  const toggle = (key: 'cashOnDelivery' | 'autoPause' | 'alertLate' | 'alertStock' | 'alertRefund' | 'dailyEmail', label: string) => <Switch label={label} checked={d[key]} onChange={(e) => setEdit({ ...edit, [key]: e.target.checked })} />;
  const pickPhoto = (f?: File) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { setPhotoError('Choose a PNG or JPG image.'); return; }
    setPhotoError('');
    setMe({ ...me, photo: URL.createObjectURL(f) });
  };

  const forms: Record<Exclude<SectionId, 'roles'>, ReactNode> = {
    profile: (
      <>
        <div className="adm-my-photo">
          <Avatar name={user.name} src={person.photo} size="xl" />
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          <Button icon={Upload} onClick={() => file.current?.click()}>Upload photo</Button>
          {person.photo && <Button variant="ghost" onClick={() => setMe({ ...me, photo: undefined })}>Remove</Button>}
          {photoError && <span className="adm-bad" role="alert">{photoError}</span>}
        </div>
        <div className="mn-form-grid">
          <Field label="Full name" error={errors.name}><Input autoComplete="name" value={person.name} onChange={(e) => setMe({ ...me, name: e.target.value })} /></Field>
          <Field label="Mobile number" error={errors.phone}><InputGroup before="+91" inputMode="tel" autoComplete="tel-national" value={person.phone} onChange={(e) => setMe({ ...me, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} /></Field>
          <Field label="Work email"><Input value={user.email} readOnly /></Field>
          <Field label="Role"><Input value={role.name} readOnly /></Field>
          <Field label="Works at" className="is-full"><Input value={role.scope === 'all' ? 'All stores' : myStores.map((s) => s.name).join(', ')} readOnly /></Field>
        </div>
      </>
    ),
    password: (
      <div className="mn-form-grid">
        <Field label="Current password"><PasswordInput autoComplete="current-password" value={pass.now} onChange={(e) => setPass({ ...pass, now: e.target.value })} /></Field>
        <Field label="New password" error={passError || undefined}><PasswordInput autoComplete="new-password" value={pass.next} onChange={(e) => { setPass({ ...pass, next: e.target.value }); setPassError(''); }} /></Field>
      </div>
    ),
    fees: <div className="mn-form-grid">{num('deliveryFee', 'Delivery fee', '₹')}{num('freeDeliveryFrom', 'Free delivery from', '₹')}{num('handlingFee', 'Handling fee', '₹')}{num('minimumOrder', 'Smallest order', '₹')}{num('commission', 'Commission from stores', '%')}</div>,
    orders: (
      <>
        <div className="mn-form-grid">{num('packWithin', 'Pack within', 'min')}{num('deliverWithin', 'Late after', 'min')}</div>
        <div className="adm-toggles adm-toggles--after">{toggle('cashOnDelivery', 'Accept cash on delivery')}{toggle('autoPause', 'Make a store inactive when more than 25 orders are waiting')}</div>
      </>
    ),
    support: (
      <div className="adm-stack">
        <h3 className="adm-sub u-m-0">Reply to shoppers within</h3>
        <div className="mn-form-grid">{num('replyMoving', 'Order on its way', 'min')}{num('replyDelivered', 'Order delivered', 'min')}{num('replyOther', 'Everything else', 'hours')}</div>
        <h3 className="adm-sub">Refunds and replacements</h3>
        <div className="mn-form-grid">{num('refundLimit', 'Needs approval above', '₹')}</div>
      </div>
    ),
    alerts: <div className="adm-toggles">{toggle('alertLate', 'Tell store managers about late orders')}{toggle('alertStock', 'Tell stock keepers when a product runs out')}{toggle('alertRefund', 'Tell support about refund requests')}{toggle('dailyEmail', 'Email managers a daily summary at 7 am')}</div>,
  };

  const changed = changedIn(current);
  return (
    <Screen title="Settings" needs={current.needs} skeleton={<div className="adm-settings" aria-busy="true" aria-label="Loading"><div className="adm-skeleton-card">{[72, 60, 66, 54].map((w) => <Skeleton key={w} width={`${w}%`} height={14} />)}</div><div className="mn-card adm-skeleton-card"><Skeleton width="24%" height={16} />{[0, 1, 2].map((i) => <Skeleton key={i} height={32} />)}</div></div>}>
      <div className={cx('adm-settings', current.id === 'roles' && 'is-wide')}>
        <nav className="adm-settings-menu" aria-label="Settings">
          {groups.map((g) => {
            const mine = g.sections.filter((s) => !s.needs || can(s.needs));
            return mine.length > 0 && (
              <NavGroup key={g.title} title={g.title}>
                {mine.map((s) => <NavItem key={s.id} as={NavLink} to={`/settings/${s.id}`} icon={s.icon} badge={changedIn(s) && <i className="adm-unsaved" role="img" aria-label="Not saved" />}>{s.label}</NavItem>)}
              </NavGroup>
            );
          })}
        </nav>
        {current.id === 'roles' ? <div className="adm-settings-main"><RoleList draft={access} setDraft={setAccess} /></div> : <form noValidate onSubmit={submit}>
          <Card
            as="section" title={current.label} titleAs="h2"
            footer={<div className="adm-settings-foot"><Button disabled={!changed} onClick={undo}>Discard</Button><Button type="submit" variant="primary" disabled={!changed || wrong}>Save</Button></div>}
          >
            {forms[current.id]}
          </Card>
        </form>}
      </div>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} icon={current.icon} danger={false} title={questions[current.id]?.title ?? ''} text={questions[current.id]?.text} confirm="Save" cancel="Go back" onConfirm={save} />
      {dialog}
    </Screen>
  );
}
