import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { BriefcaseBusiness, Clock3, MapPin, Pause, Play, UserRound } from 'lucide-react';
import { Badge, Button, MetaRow, rupees, Status, useToast } from '@/zapkart';
import { clockTime, isRunning, storeStatusInfo } from '@admin/data/rules';
import type { StoreRecord } from '@admin/data/types';
import { useStoreNumbers } from '@admin/state/metrics';
import { setStoreStatus, type StoreAction } from '@admin/api/stores';
import { useFailure } from '@admin/api/access';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { ReasonDialog } from './Dialogs';

export function StoreStatusTag({ store }: { store: StoreRecord }) {
  const info = storeStatusInfo[store.status];
  return <Status tone={info.tone}>{info.label}</Status>;
}

/**
 * Changes a store's status through the API (open, pause, archive, restore).
 * The screen changes only after the server says yes; a refusal shows as a red toast.
 */
export function useStoreStatus() {
  const { putStore } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  return useCallback(async (store: StoreRecord, action: StoreAction, reason?: string): Promise<StoreRecord | null> => {
    if (!store.dbId) return null;
    try {
      const next = await setStoreStatus(store.dbId, action, reason);
      putStore(next);
      return next;
    } catch (e) {
      const message = failed(e);
      if (message) toast({ title: `Couldn’t change ${store.name}`, text: message, tone: 'danger' });
      return null;
    }
  }, [putStore, toast, failed]);
}

export function PauseDialog({ store, open, onClose }: { store: StoreRecord; open: boolean; onClose: () => void }) {
  const change = useStoreStatus();
  const { toast } = useToast();
  return (
    <ReasonDialog
      open={open} onClose={onClose} icon={Pause} danger={false} title={`Make ${store.name} inactive?`} label="Why is it inactive?" confirm="Make inactive"
      text="Shoppers near this store can’t place new orders until you make it active. Orders already placed still need to be packed."
      reasons={['Too many orders', 'Not enough staff', 'Power cut', 'Heavy rain']}
      onConfirm={(r) => { void change(store, 'pause', r).then((ok) => ok && toast({ title: `${store.name} is inactive`, text: r, tone: 'info' })); }}
    />
  );
}

/** Pause or resume new orders for one store. */
export function StoreSwitch({ store, size }: { store: StoreRecord; size?: 'sm' | 'md' }) {
  const change = useStoreStatus();
  const { can } = useSession();
  const { toast } = useToast();
  const [ask, setAsk] = useState(false);
  if (!can('stores.open') || !isRunning(store)) return null;
  const resume = () => { void change(store, 'open').then((ok) => ok && toast({ title: `${store.name} is active` })); };
  return (
    <>
      {store.status === 'open'
        ? <Button size={size} icon={Pause} onClick={() => setAsk(true)}>Make inactive</Button>
        : <Button size={size} variant="primary" icon={Play} onClick={resume}>Make active</Button>}
      <PauseDialog store={store} open={ask} onClose={() => setAsk(false)} />
    </>
  );
}

/** One store at a glance, for the stores page. */
export function StoreCard({ store, menu }: { store: StoreRecord; menu?: ReactNode }) {
  const { staff, partners } = useAdmin();
  const { can } = useSession();
  const n = useStoreNumbers()[store.id];
  const manager = staff.find((s) => s.roleId === 'store-manager' && s.storeIds.includes(store.id) && s.status !== 'off');
  const setup = store.status === 'setup';
  return (
    <article className="mn-card adm-store-card">
      <div className="adm-store-head">
        <h2><Link to={`/stores/${store.id}`}>{store.name}</Link></h2>
        <StoreStatusTag store={store} />
        {menu}
      </div>
      <MetaRow items={[...(can('partners.view') ? [{ icon: BriefcaseBusiness, label: partners.find((p) => p.id === store.partnerId)?.name ?? 'No owner' }] : []), { icon: MapPin, label: store.pincodes.join(', ') || 'No PIN codes yet' }, { icon: Clock3, label: `${clockTime(store.opensAt)} to ${clockTime(store.closesAt)}` }, ...(can('staff.view') ? [{ icon: UserRound, label: manager?.name ?? 'No manager yet' }] : [])]} />
      {setup ? (
        <p className="adm-store-note">Add stock and a team, then make it active.</p>
      ) : (
        <dl className="adm-store-nums">
          <div><dt>Orders today</dt><dd>{n.orders}</dd></div>
          <div><dt>Sales today</dt><dd>{rupees(n.sales)}</dd></div>
          <div><dt>Waiting now</dt><dd>{n.waiting}</dd></div>
        </dl>
      )}
      {(n.late > 0 || n.refill > 0 || store.pauseReason) && !setup && (
        <div className="adm-store-flags">
          {store.pauseReason && <Badge tone="warning">{store.pauseReason}</Badge>}
          {n.late > 0 && <Badge tone="danger">{n.late} late</Badge>}
          {n.refill > 0 && <Badge>{n.refill} to refill</Badge>}
        </div>
      )}
    </article>
  );
}
