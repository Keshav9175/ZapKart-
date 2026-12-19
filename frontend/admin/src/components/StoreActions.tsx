import { useState } from 'react';
import { Archive, Pause, Pencil, Play, RotateCcw, Send, UserRound } from 'lucide-react';
import { MenuItem, plural, useToast } from '@/zapkart';
import { isActive } from '@admin/data/rules';
import type { StoreRecord } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { ConfirmDialog } from './Dialogs';
import { RowMenu } from './RowMenu';
import { PauseDialog } from './Store';
import { OwnerPanel, StorePanel } from './StorePanel';

type Job = 'edit' | 'owner' | 'pause' | 'archive';

/** Everything a person can do to a store: the "…" menu, and the panels and questions behind it. */
export function useStoreActions() {
  const { orders, partners, setStoreStatus } = useAdmin();
  const { user, can } = useSession();
  const { toast } = useToast();
  const [job, setJob] = useState<{ kind: Job; store: StoreRecord } | null>(null);
  const ask = (kind: Job, store: StoreRecord) => setJob({ kind, store });
  const close = () => setJob(null);
  const ownerOf = (s?: StoreRecord) => partners.find((p) => p.id === s?.partnerId);
  const resume = (s: StoreRecord) => { setStoreStatus(s.id, 'open', user.name); toast({ title: `${s.name} is active` }); };
  const bringBack = (s: StoreRecord) => {
    const setup = s.before === 'setup';
    setStoreStatus(s.id, setup ? 'setup' : 'paused', user.name, 'Back from the archive');
    toast({ title: `${s.name} is back`, text: setup ? 'Finish setting it up to make it active.' : 'It stays inactive until you make it active.' });
  };
  const sendLogin = (s: StoreRecord) => toast({ title: 'Login email sent again', text: ownerOf(s)?.email });
  const owner = ownerOf(job?.store);
  const left = job ? orders.filter((o) => o.storeId === job.store.id && isActive(o)).length : 0;

  const menu = (s: StoreRecord) => (can('stores.edit') || can('stores.open') || can('partners.manage')) && (
    <RowMenu label={`Actions for ${s.name}`}>
      {can('stores.edit') && <MenuItem icon={Pencil} onClick={() => ask('edit', s)}>Edit store</MenuItem>}
      {can('partners.manage') && <MenuItem icon={UserRound} onClick={() => ask('owner', s)}>Edit owner</MenuItem>}
      {can('partners.manage') && ownerOf(s)?.status === 'invited' && <MenuItem icon={Send} onClick={() => sendLogin(s)}>Send login again</MenuItem>}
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
        onConfirm={() => { if (job) { setStoreStatus(job.store.id, 'closed', user.name); toast({ title: `${job.store.name} is archived`, tone: 'info' }); } }}
      />
    </>
  );
  return { menu, panels, ask, bringBack, sendLogin };
}
