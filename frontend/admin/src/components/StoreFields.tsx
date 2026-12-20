import { DatePicker, Field, Input, Select, Slider, TagInput, TimePicker } from '@/zapkart';
import { states, withPin } from '@admin/data/address';
import { businessKinds, panFromGst, type Errors } from '@admin/data/storeForm';
import type { Partner, StoreRecord } from '@admin/data/types';

/** The fields for a store and for the business behind it. Adding and editing share them. */
interface FieldsProps<T> { value: T; onChange: (next: T) => void; errors: Errors }

const pinError = (tag: string) => (/^\d{6}$/.test(tag) ? tag : null);
const code = (v: string) => v.toUpperCase().replace(/\s/g, '');
const digits = (v: string) => v.replace(/\D/g, '');
const pad = (n: number) => String(n).padStart(2, '0');
/** "2026-12-15", the way dates are kept. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayText = (key: string) => (key ? new Date(`${key}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not added');

export function BusinessFields({ value: d, onChange, errors }: FieldsProps<Partner>) {
  return (
    <div className="mn-form-grid">
      <Field label="Business name" required error={errors.name}><Input value={d.name} placeholder="Corner Fresh Mart" onChange={(e) => onChange({ ...d, name: e.target.value })} /></Field>
      <Field label="Business type"><Select value={d.kind} onChange={(kind) => onChange({ ...d, kind })} options={businessKinds.map((k) => ({ value: k, label: k }))} /></Field>
      <Field label="Owner name" required error={errors.owner}><Input value={d.owner} onChange={(e) => onChange({ ...d, owner: e.target.value })} /></Field>
      <Field label="Owner phone" required error={errors.phone}><Input type="tel" inputMode="numeric" value={d.phone} onChange={(e) => onChange({ ...d, phone: e.target.value })} /></Field>
      <Field label="Owner email" required full hint="Their login goes to this email." error={errors.email}><Input type="email" value={d.email} onChange={(e) => onChange({ ...d, email: e.target.value.trim() })} /></Field>
    </div>
  );
}

export function PaperFields({ value: d, onChange, errors }: FieldsProps<Partner>) {
  const gst = (v: string) => {
    const filled = !d.pan || d.pan === panFromGst(d.gst);
    onChange({ ...d, gst: v, pan: filled ? panFromGst(v) : d.pan });
  };
  return (
    <div className="mn-form-grid">
      <Field label="GST number" required error={errors.gst}><Input value={d.gst} maxLength={15} placeholder="29ABCDE1234F1Z5" onChange={(e) => gst(code(e.target.value))} /></Field>
      <Field label="PAN" required error={errors.pan}><Input value={d.pan} maxLength={10} placeholder="ABCDE1234F" onChange={(e) => onChange({ ...d, pan: code(e.target.value) })} /></Field>
      <Field label="Food licence (FSSAI) number" required error={errors.fssai}><Input value={d.fssai} inputMode="numeric" maxLength={14} onChange={(e) => onChange({ ...d, fssai: digits(e.target.value) })} /></Field>
      <Field label="Food licence ends on" required error={errors.fssaiTill}><DatePicker today={new Date()} value={d.fssaiTill ? new Date(`${d.fssaiTill}T00:00`) : null} onChange={(day) => onChange({ ...d, fssaiTill: dayKey(day) })} /></Field>
      <p className="is-full u-muted">Copies of the GST certificate, PAN card, licence and cheque can be added here once file uploads are ready.</p>
    </div>
  );
}

/** `saved` = the last 4 digits of the account already on file: then the number can stay empty to keep it. */
export function BankFields({ value: d, onChange, errors, again, onAgain, saved }: FieldsProps<Partner> & { again: string; onAgain: (v: string) => void; saved?: string }) {
  const bank = (p: Partial<Partner['bank']>) => onChange({ ...d, bank: { ...d.bank, ...p } });
  return (
    <div className="mn-form-grid">
      <Field label="Name on the account" required full error={errors.holder}><Input value={d.bank.holder} autoComplete="off" onChange={(e) => bank({ holder: e.target.value })} /></Field>
      <Field label={saved ? 'New account number' : 'Account number'} required={!saved} hint={saved ? `Leave empty to keep •••• ${saved}.` : undefined} error={errors.account}><Input value={d.bank.account} inputMode="numeric" maxLength={18} autoComplete="off" onChange={(e) => bank({ account: digits(e.target.value) })} /></Field>
      <Field label={saved ? 'New account number again' : 'Account number again'} required={!saved} error={errors.again}><Input value={again} inputMode="numeric" maxLength={18} autoComplete="off" onChange={(e) => onAgain(digits(e.target.value))} /></Field>
      <Field label="IFSC" required error={errors.ifsc}><Input value={d.bank.ifsc} maxLength={11} placeholder="HDFC0001234" onChange={(e) => bank({ ifsc: code(e.target.value) })} /></Field>
    </div>
  );
}

export function StoreFields({ value: d, onChange, errors }: FieldsProps<StoreRecord>) {
  const a = d.address;
  const place = (p: Partial<StoreRecord['address']>) => onChange({ ...d, address: { ...a, ...p } });
  return (
    <>
      <div className="mn-form-grid">
        <Field label="Store name" required error={errors.name}><Input value={d.name} placeholder="Malleshwaram" onChange={(e) => onChange({ ...d, name: e.target.value })} /></Field>
        <Field label="Store phone" required error={errors.phone}><Input type="tel" value={d.phone} onChange={(e) => onChange({ ...d, phone: e.target.value })} /></Field>
        <Field label="Opens at"><TimePicker value={d.opensAt} onChange={(opensAt) => onChange({ ...d, opensAt })} /></Field>
        <Field label="Closes at" error={errors.hours}><TimePicker value={d.closesAt} onChange={(closesAt) => onChange({ ...d, closesAt })} /></Field>
      </div>
      <h4 className="adm-sub">Address</h4>
      <div className="mn-form-grid">
        <Field label="Shop no. and building" required error={errors.building}><Input value={a.building} placeholder="12, Ground floor, Lotus Plaza" onChange={(e) => place({ building: e.target.value })} /></Field>
        <Field label="Street or road" required error={errors.street}><Input value={a.street} placeholder="8th Cross" onChange={(e) => place({ street: e.target.value })} /></Field>
        <Field label="Area" required error={errors.area}><Input value={a.area} placeholder="Malleshwaram" onChange={(e) => place({ area: e.target.value })} /></Field>
        <Field label="Landmark"><Input value={a.landmark ?? ''} placeholder="Opposite the metro station" onChange={(e) => place({ landmark: e.target.value })} /></Field>
        <div className="is-full adm-city-row">
          <Field label="PIN code" required error={errors.pin}><Input value={a.pin} inputMode="numeric" maxLength={6} placeholder="560003" onChange={(e) => onChange({ ...d, address: withPin(a, digits(e.target.value)) })} /></Field>
          <Field label="City" required error={errors.city}><Input value={a.city} onChange={(e) => place({ city: e.target.value })} /></Field>
          <Field label="State" required error={errors.state}><Select value={a.state} placeholder="Choose" onChange={(state) => place({ state })} options={states} /></Field>
        </div>
        <Field label="Premises"><Select value={d.premises ?? 'rented'} onChange={(v) => onChange({ ...d, premises: v === 'owned' ? 'owned' : 'rented' })} options={[{ value: 'rented', label: 'Rented' }, { value: 'owned', label: 'Owned' }]} /></Field>
      </div>
      <h4 className="adm-sub">Delivery area</h4>
      <div className="mn-form-grid">
        <Field label="Delivers to PIN codes" required full hint="Press Enter after each one." error={errors.pins}><TagInput value={d.pincodes} validate={pinError} onChange={(pincodes) => onChange({ ...d, pincodes })} placeholder="560003" /></Field>
        <Field label="Delivers within"><Slider min={1} max={8} unit=" km" value={d.radiusKm} onChange={(radiusKm) => onChange({ ...d, radiusKm })} /></Field>
        <Field label="Promised time"><Slider min={5} max={30} unit=" min" value={d.etaMinutes} onChange={(etaMinutes) => onChange({ ...d, etaMinutes })} /></Field>
      </div>
    </>
  );
}
