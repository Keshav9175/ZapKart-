import { newAddress } from './address';
import type { Partner, StoreRecord } from './types';

export const newStore = (): StoreRecord => ({ id: '', partnerId: '', name: '', address: newAddress(), pincodes: [], phone: '', opensAt: '06:00', closesAt: '23:00', radiusKm: 3, etaMinutes: 12, status: 'setup', premises: 'rented' });

export const newOwner = (): Partner => ({
  id: '', name: '', kind: 'Sole owner', owner: '', email: '', phone: '', gst: '', pan: '', fssai: '', fssaiTill: '', bank: { holder: '', account: '', ifsc: '' }, files: {}, joined: 'Dec 2026', status: 'invited',
});

export const businessKinds = ['Sole owner', 'Partnership', 'LLP', 'Private limited'];

/** "HSR Layout" becomes "hsr-layout". */
export const slug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Like slug, with a number added when that id is taken. */
export function makeId(name: string, list: { id: string }[]) {
  const base = slug(name) || 'item';
  let id = base;
  for (let n = 2; list.some((x) => x.id === id); n++) id = `${base}-${n}`;
  return id;
}

/** The PAN is part of every GST number, so nobody has to type it twice. */
export const panFromGst = (gst: string) => gst.slice(2, 12);

/** "50200012344321" becomes "•••• 4321". */
export const maskAccount = (account: string) => (account ? `•••• ${account.slice(-4)}` : 'Not added');

const isPhone = (v: string) => /^\d{10}$/.test(v.replace(/\s/g, ''));

export type Errors = Record<string, string>;

export function businessErrors(d: Partner, list: Partner[]): Errors {
  const others = list.filter((p) => p.id !== d.id);
  const e: Errors = {};
  if (!d.name.trim()) e.name = 'Write the business name.';
  else if (others.some((p) => p.name.toLowerCase() === d.name.trim().toLowerCase())) e.name = 'This business is already added.';
  if (!d.owner.trim()) e.owner = 'Write the owner’s name.';
  if (!isPhone(d.phone)) e.phone = 'Write a 10-digit phone number.';
  if (!/^\S+@\S+\.\S+$/.test(d.email)) e.email = 'Write a full email, like name@shop.example.';
  else if (others.some((p) => p.email.toLowerCase() === d.email.toLowerCase())) e.email = 'Another owner uses this email.';
  return e;
}

export function paperErrors(d: Partner, today: string): Errors {
  const e: Errors = {};
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(d.gst)) e.gst = 'Check the GST number. It has 15 letters and digits.';
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(d.pan)) e.pan = 'Check the PAN. It looks like ABCDE1234F.';
  else if (!e.gst && panFromGst(d.gst) !== d.pan) e.pan = 'This PAN doesn’t match the GST number.';
  if (!/^\d{14}$/.test(d.fssai)) e.fssai = 'A food licence number has 14 digits.';
  if (!d.fssaiTill) e.fssaiTill = 'Choose the date.';
  else if (d.fssaiTill < today) e.fssaiTill = 'This licence has ended. Ask for a new one.';
  return e;
}

/** `keepSaved`: a business that already has an account on file may leave the number empty to keep it. */
export function bankErrors(d: Partner, again: string, keepSaved = false): Errors {
  const e: Errors = {};
  if (!d.bank.holder.trim()) e.holder = 'Write the name on the account.';
  if (keepSaved && !d.bank.account && !again) { /* keeps the saved number */ }
  else if (!/^\d{9,18}$/.test(d.bank.account)) e.account = 'An account number has 9 to 18 digits.';
  else if (again !== d.bank.account) e.again = 'The two account numbers are different.';
  if (!/^[A-Z]{4}0[A-Z\d]{6}$/.test(d.bank.ifsc)) e.ifsc = 'Check the IFSC. It looks like HDFC0001234.';
  return e;
}

export function storeErrors(d: StoreRecord, stores: StoreRecord[]): Errors {
  const others = stores.filter((s) => s.id !== d.id);
  const taken = others.find((s) => s.status !== 'closed' && s.pincodes.some((p) => d.pincodes.includes(p)));
  const e: Errors = {};
  if (!d.name.trim()) e.name = 'Write the store name.';
  else if (others.some((s) => s.name.toLowerCase() === d.name.trim().toLowerCase())) e.name = 'A store with this name already exists.';
  if (!d.phone.trim()) e.phone = 'Write the store’s phone number.';
  else if (!/^\d{10,12}$/.test(d.phone.replace(/\s/g, ''))) e.phone = 'Write a phone number with 10 to 12 digits.';
  const a = d.address;
  if (!a.building.trim()) e.building = 'Write the shop number or building.';
  if (!a.street.trim()) e.street = 'Write the street or road.';
  if (!a.area.trim()) e.area = 'Write the area.';
  if (!/^[1-9]\d{5}$/.test(a.pin)) e.pin = 'A PIN code has 6 digits.';
  if (!a.city.trim()) e.city = 'Write the city.';
  if (!a.state) e.state = 'Choose the state.';
  if (d.closesAt <= d.opensAt) e.hours = 'Closing time must be after opening time.';
  if (d.pincodes.length === 0) e.pins = 'Add at least one PIN code.';
  else if (taken) e.pins = `${taken.name} already delivers to one of these PIN codes.`;
  return e;
}
