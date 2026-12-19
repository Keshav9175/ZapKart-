import { useState } from 'react';
import { Button, Drawer, Field, InputGroup, useToast } from '@/zapkart';
import { START } from '@admin/data/clock';
import { bankErrors, businessErrors, paperErrors, storeErrors, type Errors } from '@admin/data/storeForm';
import type { Partner, StoreRecord } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { BankFields, BusinessFields, dayKey, PaperFields, StoreFields } from './StoreFields';
import { differs, useUnsavedPanel } from './Unsaved';

/** Brings the first field marked in red into view. */
const showError = () => requestAnimationFrame(() => document.querySelector('.mn-drawer.is-open [aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));

export function StorePanel({ store, onClose }: { store: StoreRecord; onClose: () => void }) {
  const { stores, saveStore } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const [d, setD] = useState(store);
  const [errors, setErrors] = useState<Errors>({});
  const { close, dialog } = useUnsavedPanel(differs(d, store), onClose);
  const save = () => {
    const e = storeErrors(d, stores);
    setErrors(e);
    if (Object.keys(e).length) { showError(); return; }
    saveStore({ ...d, name: d.name.trim() }, user.name);
    toast({ title: 'Store saved', text: d.name.trim() });
    onClose();
  };
  return (
    <><Drawer open onClose={close} title={`Edit ${store.name}`} footer={<><Button variant="primary" onClick={save}>Save store</Button><Button onClick={close}>Cancel</Button></>}>
      <div className="adm-form adm-drawer"><StoreFields value={d} errors={errors} onChange={(next) => { setD(next); setErrors({}); }} /></div>
    </Drawer>{dialog}</>
  );
}

/** The business behind a store. A change here counts for every store it owns. */
export function OwnerPanel({ owner, onClose }: { owner: Partner; onClose: () => void }) {
  const { partners, savePartner, settings } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const [d, setD] = useState(owner);
  const [again, setAgain] = useState(owner.bank.account);
  const [errors, setErrors] = useState<Errors>({});
  const { close, dialog } = useUnsavedPanel(differs({ d, again }, { d: owner, again: owner.bank.account }), onClose);
  const change = (next: Partner) => { setD(next); setErrors({}); };
  const save = () => {
    const e = { ...businessErrors(d, partners), ...paperErrors(d, dayKey(new Date(START))), ...bankErrors(d, again) };
    if (d.commission !== undefined && d.commission > 50) e.commission = 'It can be 50% at most.';
    setErrors(e);
    if (Object.keys(e).length) { showError(); return; }
    savePartner({ ...d, name: d.name.trim(), owner: d.owner.trim() }, user.name);
    toast({ title: 'Owner details saved', text: d.name.trim() });
    onClose();
  };
  return (
    <><Drawer open onClose={close} title={`Edit ${owner.name}`} footer={<><Button variant="primary" onClick={save}>Save owner</Button><Button onClick={close}>Cancel</Button></>}>
      <div className="adm-form adm-drawer">
        <BusinessFields value={d} errors={errors} onChange={change} />
        <div className="mn-form-grid"><Field label="Commission" error={errors.commission}><InputGroup after="%" inputMode="numeric" placeholder={`${settings.commission}, the usual rate`} value={d.commission ?? ''} onChange={(e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 2); change({ ...d, commission: n ? Number(n) : undefined }); }} /></Field></div>
        <h4 className="adm-sub">Documents</h4>
        <PaperFields value={d} errors={errors} onChange={change} />
        <h4 className="adm-sub">Bank account</h4>
        <BankFields value={d} errors={errors} onChange={change} again={again} onAgain={(v) => { setAgain(v); setErrors({}); }} />
      </div>
    </Drawer>{dialog}</>
  );
}
