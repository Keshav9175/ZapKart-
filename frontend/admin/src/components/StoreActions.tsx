import { useState } from 'react';
import { Archive, Pause, Pencil, Play, RotateCcw, Send, UserRound } from 'lucide-react';
import { MenuItem, plural, useToast } from '@/zapkart';
import { isActive } from '@admin/data/rules';
import type { StoreRecord } from '@admin/data/types';
import { sendOwnerLogin } from '@admin/api/stores';
import { useFailure } from '@admin/api/access';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { ConfirmDialog } from './Dialogs';
import { RowMenu } from './RowMenu';
import { PauseDialog, useStoreStatus } from './Store';
import { OwnerPanel, StorePanel } from './StorePanel';

type Job = 'edit' | 'owner' | 'pause' | 'archive';

/** Everything a person can do to a store: the "…" menu, and the panels and questions behind it. */
export function useStoreActions() {
  const { orders, partners, putPartner } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const change = useStoreStatus();
  const failed = useFailure();
  const [job, setJob] = useState<{ kind: Job; store: StoreRecord } | null>(null);
  const ask = (kind: Job, store: StoreRecord) => setJob({ kind, store });
  const close = () => setJob(null);
  const ownerOf = (s?: StoreRecord) => partners.find((p) => p.id === s?.partnerId);
  const resume = (s: StoreRecord) => { void change(s, 'open').then((ok) => ok && toast({ title: `${s.name} is active` })); };
  const bringBack = (s: StoreRecord) => {
    void change(s, 'restore').then((next) => next && toast({ title: `${s.name} is back`, text: next.status === 'setup' ? 'Finish setting it up to make it active.' : 'It stays inactive until you make it active.' }));
  };
  /** Emails the owner a new 7-day link to set their password (or their first one, for a business added before logins). */
  const sendLogin = async (s: StoreRecord) => {
    const owner = ownerOf(s);
    if (!owner?.dbId) return;
    try {
      const { inviteSent } = await sendOwnerLogin(owner.dbId);
      putPartner({ ...owner, login: 'invited', status: 'invited' });
      toast(inviteSent ? { title: owner.login === 'none' ? 'Login email sent' : 'Login email sent again', text: owner.email } : { title: 'Login made, but the email didn’t go', text: 'Check the mail settings, then send it again.', tone: 'danger' });
    } catch (e) {
      const message = failed(e);
      if (message) toast({ title: 'Couldn’t send the login', text: message, tone: 'danger' });
    }
  };
  const canSendLogin = (s: StoreRecord) => { const o = ownerOf(s); return !!o && (o.login === 'invited' || o.login === 'none'); };
  const owner = ownerOf(job?.store);
  const left = job ? orders.filter((o) => o.storeId === job.store.id && isActive(o)).length : 0;

  const menu = (s: StoreRecord) => (can('stores.edit') || can('stores.open') || can('partners.manage')) && (
    <RowMenu label={`Actions for ${s.name}`}>
      {can('stores.edit') && <MenuItem icon={Pencil} onClick={() => ask('edit', s)}>Edit store</MenuItem>}
      {can('partners.manage') && <MenuItem icon={UserRound} onClick={() => ask('owner', s)}>Edit owner</MenuItem>}
      {can('partners.manage') && canSendLogin(s) && <MenuItem icon={Send} onClick={() => void sendLogin(s)}>{ownerOf(s)?.login === 'none' ? 'Send login' : 'Send login again'}</MenuItem>}
      {can('stores.open') && s.status === 'open' && <MenuItem icon={Pause} onClick={() => ask('pause', s)}>Make inactive</MenuItem>}
      {can('stores.open') && s.status === 'paused' && <MenuItem icon={Play} onClick={() => resume(s)}>Make active</MenuItem>}
      {can('stores.create') && (s.status === 'closed' ? <MenuItem icon={RotateCcw} onClick={() => bringBack(s)}>Bring back</MenuItem> : <MenuItem icon={Archive} danger onClick={() => ask('archive', s)}>Archive</MenuItem>)}
    </RowMenu>
  );

  const panels = (
    <>
      {job?.kind === 'edit' && <StorePanel store={job.store} onClose={close} />}
      {job?.kind === 'owner' && owner && <OwnerPanel owner={owner} onClose={close} />}
      {job?.kind === 'pause' && <PauseDialog store={job.store} open onClose={close} />}
      <ConfirmDialog
        open={job?.kind === 'archive'} onClose={close} icon={Archive} title={`Archive ${job?.store.name}?`} confirm="Archive store" cancel="Keep it"
        text={`Shoppers won’t see it or order from it. ${left ? `${plural(left, 'order')} already placed still need to be packed. ` : ''}You can bring it back any time.`}
        onConfirm={() => { if (job) { const s = job.store; void change(s, 'archive').then((ok) => ok && toast({ title: `${s.name} is archived`, tone: 'info' })); } }}
      />
    </>
  );
  return { menu, panels, ask, bringBack, sendLogin, canSendLogin };
}
