import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Mail } from 'lucide-react';
import { Alert, Button, ButtonLink, Checkbox, DescriptionList, Field, FormWizard, RadioGroup, Select } from '@/zapkart';
import { Screen } from '@admin/components/Screen';
import { State } from '@admin/components/States';
import { BankFields, BusinessFields, dayKey, dayText, PaperFields, StoreFields } from '@admin/components/StoreFields';
import { differs, useUnsavedPage } from '@admin/components/Unsaved';
import { addressText } from '@admin/data/address';
import { createPartner, createStore, listStock, partnerBody, storeBody, toInventory } from '@admin/api/stores';
import { useFailure } from '@admin/api/access';
import { clockTime } from '@admin/data/rules';
import { bankErrors, businessErrors, maskAccount, newOwner, newStore, paperErrors, storeErrors, type Errors } from '@admin/data/storeForm';
import type { Partner } from '@admin/data/types';
import { useAdmin } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

/** Bring a store on board: who owns it, their papers and bank, then the store. The owner gets a login by email. */
export default function StoreNew() {
  const { partners, stores, putPartner, putStore, replaceInventory } = useAdmin();
  const { can } = useSession();
  const failed = useFailure();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const busy = useRef(false);
  /** The new business, once the server saved it. A retry after a failed store save uses it instead of adding it again. */
  const savedBusiness = useRef<Partner | null>(null);
  const go = useNavigate();
  const mayAdd = can('partners.manage');
  const [start] = useState(() => ({ who: mayAdd ? 'new' : 'known', known: '', owner: newOwner(), again: '', store: newStore() }));
  const [d, setD] = useState(start);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [made, setMade] = useState<{ id: string; text: string } | null>(null);
  const { dialog } = useUnsavedPage(!made && differs(d, start));
  const set = (p: Partial<typeof d>) => { setD({ ...d, ...p }); setErrors({}); };
  const fresh = d.who === 'new';
  const owner = fresh ? d.owner : partners.find((p) => p.id === d.known);
  const check = (e: Errors) => { setErrors(e); return Object.keys(e).length ? 'Check the fields marked in red.' : null; };

  /**
   * 1. A new business is saved first (the server also makes the owner's login and emails it).
   * 2. Then the store, which starts "setting up" with an empty shelf for every product.
   * If step 2 fails, the business is already saved and kept in savedBusiness, so trying again doesn't add it twice.
   * (The form itself stays the same: changing "who" here would remove steps while the wizard is on the last one.)
   */
  const finish = async () => {
    if (!owner || busy.current) return;
    busy.current = true; setSaving(true); setProblem('');
    let business = owner;
    let mailed: boolean | null = null;
    try {
      if (fresh && savedBusiness.current) {
        business = savedBusiness.current; mailed = true;
      } else if (fresh) {
        const made = await createPartner(partnerBody(owner));
        business = made.partner; mailed = made.inviteSent;
        savedBusiness.current = business;
        putPartner(business);
      }
      if (!business.dbId) throw new Error('This business has no record yet. Reload the page and try again.');
      const store = await createStore(business.dbId, storeBody(d.store));
      putStore(store);
      try { replaceInventory(toInventory(await listStock(), [...stores, store])); } catch { /* the shelf shows after a reload */ }
      setMade({
        id: store.id,
        text: mailed === null ? `${business.owner} sees it with their usual login. Next, add a team and stock.`
          : mailed ? `We sent a login to ${business.email}. Next, add a team and stock.`
          : `The login for ${business.email} is made, but the email didn’t go. Send it again from the store page. Next, add a team and stock.`,
      });
    } catch (e) {
      const message = failed(e);
      if (message) setProblem(business !== owner ? `${business.name} is saved, but the store isn’t: ${message}` : message);
    } finally {
      busy.current = false; setSaving(false);
    }
  };

  const back = { to: '/stores', label: 'Stores' };
  if (made) {
    return (
      <Screen title="Store added" needs="stores.create" back={back} width="narrow">
        <div className="mn-card"><State art="store-ready" title={`${d.store.name.trim()} is added`} text={made.text} actions={<><ButtonLink as={Link} to="/stores">See all stores</ButtonLink><Button variant="primary" onClick={() => go(`/stores/${made.id}`)}>Set up store</Button></>} /></div>
      </Screen>
    );
  }
  const s = d.store;
  return (
    <Screen title="Add store" needs="stores.create" back={back} width="narrow">
      {dialog}
      {problem && <Alert tone="danger" title="Couldn’t add the store" text={problem} />}
      {saving && <Alert tone="info" title="Adding the store…" text="This takes a moment." />}
      <div className="mn-card adm-wizard" aria-busy={saving}>
        <FormWizard finishLabel={fresh ? 'Add store and send login' : 'Add store'} onFinish={() => void finish()} steps={[
          {
            title: 'Owner', validate: () => (fresh ? check(businessErrors(d.owner, partners)) : check(owner ? {} : { known: 'Choose a business.' })), content: (
              <div className="adm-stack">
                {mayAdd && <Field label="Who owns this store?" group><RadioGroup direction="horizontal" value={d.who} onChange={(who) => set({ who })} options={[{ value: 'new', label: 'New business' }, { value: 'known', label: 'Already on ZapKart' }]} /></Field>}
                {fresh ? <BusinessFields value={d.owner} errors={errors} onChange={(next) => set({ owner: next })} />
                  : <Field label="Business" required error={errors.known}><Select value={d.known} placeholder="Choose" onChange={(known) => set({ known })} options={partners.map((p) => ({ value: p.id, label: p.name }))} /></Field>}
              </div>
            ),
          },
          ...(fresh ? [
            { title: 'Documents', validate: () => check(paperErrors(d.owner, dayKey(new Date()))), content: <PaperFields value={d.owner} errors={errors} onChange={(next) => set({ owner: next })} /> },
            { title: 'Bank', validate: () => check(bankErrors(d.owner, d.again)), content: <BankFields value={d.owner} errors={errors} onChange={(next) => set({ owner: next })} again={d.again} onAgain={(again) => set({ again })} /> },
          ] : []),
          { title: 'Store', validate: () => check(storeErrors(s, stores)), content: <StoreFields value={s} errors={errors} onChange={(store) => set({ store })} /> },
          {
            title: 'Review', validate: () => (fresh && !agreed ? 'The owner has to agree to the seller terms first.' : null), content: owner && (
              <div className="adm-stack">
                {fresh ? <Alert tone="neutral" icon={Mail} title={`A login goes to ${owner.email}`} text="The email has a link to set their own password. The link works for 7 days." />
                  : <Alert tone="neutral" icon={Mail} title={`${owner.owner} keeps the same login`} text="The new store shows up in their account." />}
                <h4 className="adm-sub">Owner</h4>
                <DescriptionList items={[
                  { term: 'Business', detail: `${owner.name}, ${owner.kind.toLowerCase()}` }, { term: 'Owner', detail: `${owner.owner}, ${owner.phone}` },
                  ...(fresh ? [{ term: 'GST number', detail: owner.gst }, { term: 'PAN', detail: owner.pan }, { term: 'Food licence', detail: `${owner.fssai}, until ${dayText(owner.fssaiTill)}` }] : []),
                  { term: 'Bank account', detail: `${maskAccount(owner.bank.account)}, ${owner.bank.ifsc}` },
                ]} />
                <h4 className="adm-sub">Store</h4>
                <DescriptionList items={[
                  { term: 'Store name', detail: s.name }, { term: 'Address', detail: addressText(s.address) }, { term: 'Phone', detail: s.phone }, { term: 'Hours', detail: `${clockTime(s.opensAt)} to ${clockTime(s.closesAt)}` },
                  { term: 'PIN codes', detail: s.pincodes.join(', ') }, { term: 'Delivery', detail: `Within ${s.radiusKm} km, in ${s.etaMinutes} min` },
                ]} />
                {fresh && <Checkbox checked={agreed} onChange={(e) => setAgreed(e.target.checked)} label="The owner agrees to the ZapKart seller terms" />}
              </div>
            ),
          },
        ]} />
      </div>
    </Screen>
  );
}
