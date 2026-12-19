import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Briefcase, Check, Home, LocateFixed, MapPin } from 'lucide-react';
import { cx } from '../core/utils';
import { EmptyState } from '../feedback/EmptyState';
import { Art } from '../illustrations/Art';
import { Alert } from '../feedback/Alert';
import { Field } from '../forms/Field';
import { Input, SearchInput } from '../forms/Input';
import { SegmentedControl } from '../forms/Segmented';
import { Modal } from '../overlays/Modal';
import { useDiscard } from '../overlays/useDiscard';
import { Button } from '../primitives/Button';
import { Text } from '../primitives/Text';
import { focusFirstError, PhoneField } from './Account';
import { cleanText, phoneError } from './contact';
import { plural } from './format';
import { PinMap, streetAt } from './PinMap';
import { DeliveryTime } from './Product';
import type { AddressDetails, DeliveryLocation, Product, StoreBranch } from './types';

const ICONS = { Home, Work: Briefcase, Other: MapPin };
/** Home, Work or Other. Places without details, such as an area, go by their name. */
export const placeKind = (p: DeliveryLocation): AddressDetails['kind'] => p.details?.kind ?? (p.label === 'Home' || p.label === 'Work' ? p.label : 'Other');
export const placeIcon = (p: DeliveryLocation) => ICONS[placeKind(p)];

/* ------------------------------------------------------------ PlaceOption */

export interface PlaceOptionProps {
  place: DeliveryLocation;
  /** Store that delivers here. Leave out when none does. */
  store?: StoreBranch;
  /** We are delivering here now. */
  current?: boolean;
  onPick: () => void;
}

/** One place to deliver to, with how fast we can reach it. One tap picks it. */
export function PlaceOption({ place, store, current, onPick }: PlaceOptionProps) {
  const Icon = placeIcon(place);
  return (
    <button type="button" className={cx('mn-place', current && 'is-current', !store && 'is-none')} aria-current={current || undefined} data-autofocus={current || undefined} onClick={onPick}>
      <Icon aria-hidden className="mn-place-icon" />
      <span className="mn-place-text">
        <span className="mn-place-name"><span className="u-truncate">{place.label}</span>{current && <span className="mn-place-now"><Check aria-hidden />Delivering here</span>}</span>
        <span className="mn-place-line" title={place.line}>{place.line}</span>
      </span>
      {!store ? <span className="mn-place-none">Not in our area yet</span>
        : store.open ? <DeliveryTime minutes={store.etaMinutes} />
        : <span className="mn-eta is-closed">Opens {store.opensAt}</span>}
    </button>
  );
}

/* ------------------------------------------------------------ AddressForm */

const PLACE_NAMES = [{ value: 'Home', label: 'Home', icon: Home }, { value: 'Work', label: 'Work', icon: Briefcase }, { value: 'Other', label: 'Other', icon: MapPin }];

/** Everything typed in the address form. */
export interface AddressDraft extends Omit<AddressDetails, 'street'> {
  /** Name of an "Other" address: "Parents". */
  name: string;
  receiver: string;
  phone: string;
}

/** Starts the form from a saved address, or from the person who is logged in. */
export function draftOf(address?: DeliveryLocation, person?: { name?: string; phone?: string }, kind: AddressDetails['kind'] = 'Home'): AddressDraft {
  const { house = '', floor = '', building = '', landmark = '' } = address?.details ?? {};
  const k = address ? placeKind(address) : kind;
  return {
    kind: k, house, floor, building, landmark, name: address && k === 'Other' ? address.label : '',
    receiver: address?.receiver ?? person?.name ?? '', phone: address?.phone ?? person?.phone ?? '',
  };
}

export interface AddressFormProps {
  /** The area that was searched for or detected. */
  area: DeliveryLocation;
  /** Street under the map pin. */
  street: string;
  /** What the fields start with. See `draftOf`. */
  initial?: AddressDraft;
  /** Called after every change, to keep what was typed while the map is open. */
  onDraft?: (draft: AddressDraft) => void;
  /** Keeps this id, for an address that is edited. */
  id?: string;
  onBack: () => void;
  onSave: (address: DeliveryLocation) => void;
}

type AddressErrors = Partial<Record<keyof AddressDraft, string>>;

/** After the map: flat, floor and building, then who receives the order. */
export function AddressForm({ area, street, initial, onDraft, id, onBack, onSave }: AddressFormProps) {
  const [d, setD] = useState<AddressDraft>(() => initial ?? draftOf());
  const [errors, setErrors] = useState<AddressErrors>({});
  const change = (next: Partial<AddressDraft>) => {
    const all = { ...d, ...next };
    setD(all);
    onDraft?.(all);
    setErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(next).map((k) => [k, undefined])) }));
  };
  const text = (key: Exclude<keyof AddressDraft, 'kind' | 'phone'>) => ({ value: d[key], maxLength: 60, onChange: (e: ChangeEvent<HTMLInputElement>) => change({ [key]: e.target.value }) });

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = { ...d, house: cleanText(d.house), floor: cleanText(d.floor), building: cleanText(d.building), landmark: cleanText(d.landmark), name: cleanText(d.name), receiver: cleanText(d.receiver) };
    const label = v.kind === 'Other' ? v.name : v.kind;
    const next: AddressErrors = {
      name: label ? undefined : 'Give this address a name',
      house: v.house ? undefined : 'Enter your flat or house number',
      receiver: v.receiver ? undefined : 'Enter a name',
      phone: phoneError(v.phone),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return void focusFirstError(e.currentTarget);
    const line = [v.house, v.floor && `floor ${v.floor}`, v.building, street, v.landmark && `near ${v.landmark}`, area.label].filter(Boolean).join(', ');
    const { kind, house, floor, building, landmark } = v;
    onSave({ id: id ?? `address-${Date.now()}`, label, line, pincode: area.pincode, receiver: v.receiver, phone: v.phone, details: { kind, house, floor, building, landmark, street } });
  };

  return (
    <form className="mn-address" onSubmit={submit} noValidate>
      <div className="mn-address-area">
        <MapPin aria-hidden className="mn-place-icon" />
        <span className="mn-place-text"><span className="mn-place-name">{area.label}</span><span className="mn-place-line">{street}, {area.line}</span></span>
        <Button variant="link" onClick={onBack}>Change</Button>
      </div>
      <Field group label="Save address as">
        <SegmentedControl variant="pills" className="mn-address-kinds" value={d.kind} onChange={(kind) => change({ kind: kind as AddressDraft['kind'] })} options={PLACE_NAMES} />
      </Field>
      {d.kind === 'Other' && <Field label="Address name" error={errors.name}><Input placeholder="Parents, gym, hostel" {...text('name')} /></Field>}
      <div className="mn-form-grid">
        <Field label="Flat or house number" error={errors.house}><Input data-autofocus autoComplete="address-line1" {...text('house')} /></Field>
        <Field label="Floor (optional)"><Input {...text('floor')} /></Field>
        <Field full label="Building or apartment (optional)"><Input autoComplete="address-line2" {...text('building')} /></Field>
        <Field full label="Landmark (optional)"><Input {...text('landmark')} /></Field>
        <Field label="Receiver’s name" error={errors.receiver}><Input autoComplete="name" {...text('receiver')} /></Field>
        <PhoneField size="md" label="Receiver’s phone" error={errors.phone} value={d.phone} onChange={(phone) => change({ phone })} />
      </div>
      <Button type="submit" variant="primary" size="lg" block>Save address</Button>
    </form>
  );
}

/* ---------------------------------------------------------------- MapStep */

export interface MapStepProps {
  area: DeliveryLocation;
  /** Street to start with, for an address that is edited. */
  street?: string;
  storeFor: (pincode: string) => StoreBranch | undefined;
  search: (query: string) => DeliveryLocation[];
  detect: () => Promise<DeliveryLocation>;
  onConfirm: (area: DeliveryLocation, street: string) => void;
}

/** Put the pin on the door: drag the map, search for a place, or go to where you are now. */
export function MapStep({ area: first, street: firstStreet, storeFor, search, detect, onConfirm }: MapStepProps) {
  const [area, setArea] = useState(first);
  const [street, setStreet] = useState(() => firstStreet ?? streetAt(0, 0));
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const store = storeFor(area.pincode);
  const found = search(query);
  const show = (next: DeliveryLocation) => { setArea(next); setStreet(streetAt(0, 0)); setQuery(''); };
  const locate = async () => { setLocating(true); show(await detect()); setLocating(false); };
  return (
    <div className="mn-mapstep">
      <div className="mn-mapstep-map">
        <PinMap key={area.id} onStreet={setStreet} onLocate={locate} locating={locating} />
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) show(found[0]); }}>
          <SearchInput aria-label="Search on the map" placeholder="Search area or pincode" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
          {query.trim() && (
            <ul aria-label="Matching areas">
              {found.map((p) => <li key={p.id}><button type="button" onClick={() => show(p)}><MapPin aria-hidden /><span>{p.label}<small>{p.line}</small></span></button></li>)}
              {found.length === 0 && <li role="status">No area found. Check the spelling.</li>}
            </ul>
          )}
        </form>
      </div>
      <div className="mn-address-area">
        <MapPin aria-hidden className="mn-place-icon" />
        <span className="mn-place-text" aria-live="polite"><span className="mn-place-name">{area.label}</span><span className="mn-place-line">{store ? `${street}, ${area.line}` : 'We don’t deliver here yet'}</span></span>
        {store?.open && <DeliveryTime minutes={store.etaMinutes} />}
      </div>
      <Button variant="primary" size="lg" block disabled={!store} onClick={() => onConfirm(area, street)}>Confirm location</Button>
    </div>
  );
}

/* --------------------------------------------------------- LocationPicker */

export interface LocationPickerProps {
  open: boolean;
  onClose: () => void;
  /** Saved addresses of the person who is logged in. Empty for everyone else. */
  addresses: DeliveryLocation[];
  current: DeliveryLocation;
  /** Store that serves a pincode, or undefined when we do not deliver there. */
  storeFor: (pincode: string) => StoreBranch | undefined;
  /** Areas that match what was typed. */
  search: (query: string) => DeliveryLocation[];
  /** Finds where the person is now. */
  detect: () => Promise<DeliveryLocation>;
  /** Cart products the new store does not carry. */
  missingAt: (store: StoreBranch) => Product[];
  onChange: (location: DeliveryLocation, store: StoreBranch) => void;
  /** Logged in: a new place asks for the full address and is saved. */
  onSave?: (address: DeliveryLocation) => void;
  /** Who is logged in, to fill in the receiver. */
  person?: { name?: string; phone?: string };
  /** Logged out: offers log in to reach saved addresses. */
  onLogIn?: () => void;
  /** save: only adds or edits an address. Where we deliver now stays the same. */
  purpose?: 'deliver' | 'save';
  /** With purpose "save": the address to change. It starts at its details. */
  editing?: DeliveryLocation;
}

type Step =
  | { name: 'choose' }
  | { name: 'map'; location: DeliveryLocation; street?: string }
  | { name: 'details'; location: DeliveryLocation; store?: StoreBranch; street: string }
  | { name: 'not-served'; location: DeliveryLocation }
  | { name: 'missing'; location: DeliveryLocation; store: StoreBranch; products: Product[] };

/**
 * Choose where to deliver: search, use the current location, or tap a saved address. Every place shows its
 * delivery time. Warns before switching to a store that lacks something in the cart, and says so plainly
 * when an area is not served.
 */
export function LocationPicker({ open, onClose, addresses, current, storeFor, search, detect, missingAt, onChange, onSave, person, onLogIn, purpose = 'deliver', editing }: LocationPickerProps) {
  const saving = purpose === 'save';
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [draft, setDraft] = useState<AddressDraft>();
  const [wasOpen, setWasOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  // Goes up on close, so a late answer from `detect` is ignored.
  const visit = useRef(0);

  const found = search(query);
  const isSaved = (place: DeliveryLocation) => addresses.some((a) => a.id === place.id);

  // An address that is edited opens at its details, with the map one step back
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && editing) {
      setDraft(undefined);
      setStep({ name: 'details', location: search(editing.pincode)[0] ?? editing, store: storeFor(editing.pincode), street: editing.details?.street ?? streetAt(0, 0) });
    }
  }

  const reset = () => {
    visit.current += 1;
    setDraft(undefined);
    setStep({ name: 'choose' });
    setQuery('');
    setLocating(false);
  };
  const close = () => {
    onClose();
    reset();
  };
  const { tryClose, confirm: discard } = useDiscard(Boolean(draft), close);
  const apply = (location: DeliveryLocation, store?: StoreBranch) => {
    if (onSave && (saving || !isSaved(location))) onSave(location);
    if (!saving && store) onChange(location, store);
    close();
  };
  const deliverTo = (location: DeliveryLocation, store?: StoreBranch) => {
    const products = store ? missingAt(store) : [];
    if (store && products.length) return setStep({ name: 'missing', location, store, products });
    apply(location, store);
  };
  const pick = (place: DeliveryLocation) => {
    const store = storeFor(place.pincode);
    if (!store) return setStep({ name: 'not-served', location: place });
    if (onSave && !isSaved(place)) return setStep({ name: 'map', location: place });
    if (place.id === current.id) return close();
    deliverTo(place, store);
  };
  const confirm = (location: DeliveryLocation, street: string) => {
    const store = storeFor(location.pincode);
    if (!store) return;
    if (onSave) setStep({ name: 'details', location, store, street });
    else deliverTo(location, store);
  };
  const useCurrent = async () => {
    const started = visit.current;
    setLocating(true);
    const place = await detect();
    if (visit.current !== started) return;
    setLocating(false);
    setStep({ name: 'map', location: place });
  };

  const list = (places: DeliveryLocation[], label: string) => (
    <ul className="mn-places" aria-label={label}>
      {places.map((p) => <li key={p.id}><PlaceOption place={p} store={storeFor(p.pincode)} current={p.id === current.id} onPick={() => pick(p)} /></li>)}
    </ul>
  );
  const back = <Button size="lg" icon={ArrowLeft} autoFocus onClick={reset}>Choose another</Button>;

  return (
    <>
    <Modal
      open={open}
      onClose={tryClose}
      title={
        step.name === 'missing' ? `${plural(step.products.length, 'item')} not sold at this store`
          : step.name === 'map' ? 'Set the pin on your door'
          : editing ? 'Edit address'
          : saving ? 'Add an address'
          : step.name === 'details' || (onSave && !addresses.length) ? 'Add your delivery address'
          : 'Where should we deliver?'
      }
      footer={
        step.name === 'missing' ? (
          <>
            {back}
            <Button variant="primary" size="lg" onClick={() => apply(step.location, step.store)}>{saving ? 'Save and remove' : 'Switch and remove'}</Button>
          </>
        ) : undefined
      }
    >
      {step.name === 'choose' && (
        <div className="mn-picker">
          <form role="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) pick(found[0]); }}>
            <SearchInput aria-label="Search for a location" placeholder="Search area or pincode" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
          </form>
          {query.trim() ? (
            <>
              {found.length > 0 && list(found, 'Matching areas')}
              <p className={found.length ? 'u-sr' : 'mn-picker-none'} role="status">{found.length ? `${plural(found.length, 'area')} found` : 'No area found. Check the spelling, or type your 6-digit pincode.'}</p>
            </>
          ) : (
            <>
              <Button block icon={LocateFixed} loading={locating} onClick={useCurrent}>Use my current location</Button>
              {!saving && addresses.length > 0 && (
                <section>
                  <h3 className="mn-picker-title">Saved addresses</h3>
                  {list(addresses, 'Saved addresses')}
                </section>
              )}
              {onLogIn && <p className="mn-account-switch">Have saved addresses? <Button variant="link" onClick={() => { close(); onLogIn(); }}>Log in</Button></p>}
            </>
          )}
        </div>
      )}
      {step.name === 'map' && <MapStep area={step.location} street={step.street} storeFor={storeFor} search={search} detect={detect} onConfirm={confirm} />}
      {step.name === 'details' && (
        <AddressForm
          area={step.location}
          street={step.street}
          id={editing?.id}
          initial={draft ?? draftOf(editing, person, addresses.some((a) => placeKind(a) === 'Home') ? 'Other' : 'Home')}
          onDraft={setDraft}
          onBack={() => setStep({ name: 'map', location: step.location, street: step.street })}
          onSave={(address) => deliverTo(address, step.store)}
        />
      )}
      {step.name === 'not-served' && (
        <EmptyState
          art={<Art name="no-service" />}
          title={`We don’t deliver to ${step.location.pincode} yet`}
          text="There is no ZapKart store close enough to reach you in time. Your current location and cart have not changed."
          actions={back}
        />
      )}
      {step.name === 'missing' && (
        <div className="mn-picker">
          <Text variant="body">
            {step.store.name} delivers to {step.location.label}, but doesn’t carry these. They will be removed from your cart.
          </Text>
          <ul className="mn-picker-missing">
            {step.products.map((p) => <li key={p.id}>{p.name}</li>)}
          </ul>
          {!step.store.open && <Alert tone="warning" title="This store is closed right now" text={`You can order from ${step.store.opensAt}.`} />}
        </div>
      )}
    </Modal>
    {discard}
    </>
  );
}
