import { useState } from 'react';
import { Alert, Button, Drawer, Field, InputGroup, useToast } from '@/zapkart';
import { changed, partnerBody, storeBody, updatePartner, updateStore } from '@admin/api/stores';
import { useFailure } from '@admin/api/access';
import { bankErrors, businessErrors, paperErrors, storeErrors, type Errors } from '@admin/data/storeForm';
import type { Partner, StoreRecord } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { BankFields, BusinessFields, dayKey, PaperFields, StoreFields } from './StoreFields';
import { differs, useUnsavedPanel } from './Unsaved';

/** Brings the first field marked in red into view. */
const showError = () => requestAnimationFrame(() => document.querySelector('.mn-drawer.is-open [aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
/** Brings the server's message (top of the panel) into view. */
const showProblem = () => requestAnimationFrame(() => document.querySelector('.mn-drawer.is-open .mn-alert')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));

export function StorePanel({ store, onClose }: { store: StoreRecord; onClose: () => void }) {
  const { stores, putStore } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  const [d, setD] = useState(store);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const { close, dialog } = useUnsavedPanel(differs(d, store), onClose);
  // Sends only the fields that changed. The server checks PIN codes and the name again.
  const save = async () => {
    const e = storeErrors(d, stores);
    setErrors(e);
    if (Object.keys(e).length) { showError(); return; }
    const body = changed(storeBody(d), storeBody(store));
    if (!Object.keys(body).length || !store.dbId) { onClose(); return; }
    setSaving(true); setProblem('');
    try {
      putStore(await updateStore(store.dbId, body));
      toast({ title: 'Store saved', text: d.name.trim() });
      onClose();
    } catch (err) {
      setProblem(failed(err)); setSaving(false); showProblem();
    }
  };
  return (
    <><Drawer open onClose={close} title={`Edit ${store.name}`} footer={<><Button variant="primary" loading={saving} onClick={() => void save()}>Save store</Button><Button onClick={close}>Cancel</Button></>}>
      <div className="adm-form adm-drawer">
        {problem && <Alert tone="danger" title="Couldn’t save the store" text={problem} />}
        <StoreFields value={d} errors={errors} onChange={(next) => { setD(next); setErrors({}); }} />
      </div>
    </Drawer>{dialog}</>
  );
}

/** The business behind a store. A change here counts for every store it owns. */
export function OwnerPanel({ owner, onClose }: { owner: Partner; onClose: () => void }) {
  const { partners, putPartner, settings } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  // Only the last 4 digits come from the server, so the number starts empty: empty = keep the saved one.
  const start = { ...owner, bank: { ...owner.bank, account: '' } };
  const saved = owner.bank.account || undefined;
  const [d, setD] = useState(start);
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const { close, dialog } = useUnsavedPanel(differs({ d, again }, { d: start, again: '' }), onClose);
  const change = (next: Partner) => { setD(next); setErrors({}); };
  const save = async () => {
    const e = { ...businessErrors(d, partners), ...paperErrors(d, dayKey(new Date())), ...bankErrors(d, again, !!saved) };
    if (d.commission !== undefined && d.commission > 50) e.commission = 'It can be 50% at most.';
    setErrors(e);
    if (Object.keys(e).length) { showError(); return; }
    const body = changed(partnerBody(d), partnerBody(start));
    if (!d.bank.account) delete body.bankAccount;
    if (!Object.keys(body).length || !owner.dbId) { onClose(); return; }
    setSaving(true); setProblem('');
    try {
      putPartner(await updatePartner(owner.dbId, body));
      toast({ title: 'Owner details saved', text: d.name.trim() });
      onClose();
    } catch (err) {
      setProblem(failed(err)); setSaving(false); showProblem();
    }
  };
  return (
    <><Drawer open onClose={close} title={`Edit ${owner.name}`} footer={<><Button variant="primary" loading={saving} onClick={() => void save()}>Save owner</Button><Button onClick={close}>Cancel</Button></>}>
      <div className="adm-form adm-drawer">
        {problem && <Alert tone="danger" title="Couldn’t save the owner" text={problem} />}
        <BusinessFields value={d} errors={errors} onChange={change} />
        <div className="mn-form-grid"><Field label="Commission" error={errors.commission}><InputGroup after="%" inputMode="numeric" placeholder={`${settings.commission}, the usual rate`} value={d.commission ?? ''} onChange={(e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 2); change({ ...d, commission: n ? Number(n) : undefined }); }} /></Field></div>
        <h4 className="adm-sub">Documents</h4>
        <PaperFields value={d} errors={errors} onChange={change} />
        <h4 className="adm-sub">Bank account</h4>
        <BankFields value={d} errors={errors} onChange={change} again={again} onAgain={(v) => { setAgain(v); setErrors({}); }} saved={saved} />
      </div>
    </Drawer>{dialog}</>
  );
}
