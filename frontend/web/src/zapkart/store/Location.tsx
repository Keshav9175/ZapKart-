import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Briefcase, Check, Home, LocateFixed, MapPin, Search } from 'lucide-react';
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
import { hasMap } from '@/maps/google-maps';
import { PinMap } from './PinMap';
import { DeliveryTime } from './Product';
import { closedTitle, whenOpen } from './store-hours';
import type { AddressDetails, DeliveryLocation, MapPoint, Product, StoreBranch } from './types';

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
        : <span className="mn-eta is-closed">{store.paused ? whenOpen(store) : `Opens ${store.opensAt}`}</span>}
    </button>
  );
}

/* ------------------------------------------------------------ AddressForm */

const PLACE_NAMES = [{ value: 'Home', label: 'Home', icon: Home }, { value: 'Work', label: 'Work', icon: Briefcase }, { value: 'Other', label: 'Other', icon: MapPin }];

/** Everything typed in the address form. */
export interface AddressDraft extends Omit<AddressDetails, 'area'> {
  /** Name of an "Other" address: "Parents". */
  name: string;
  receiver: string;
  phone: string;
}

/** Starts the form from a saved address, or from the person who is logged in. */
export function draftOf(address?: DeliveryLocation, person?: { name?: string; phone?: string }, kind: AddressDetails['kind'] = 'Home'): AddressDraft {
  const { house = '', floor = '', building = '', landmark = '', street = '' } = address?.details ?? {};
  const k = address ? placeKind(address) : kind;
  return {
    kind: k, house, floor, building, landmark, street, name: address && k === 'Other' ? address.label : '',
    receiver: address?.receiver ?? person?.name ?? '', phone: address?.phone ?? person?.phone ?? '',
  };
}

export interface AddressFormProps {
  /** The area that was searched for or detected. */
  area: DeliveryLocation;
  /** Street under the map pin. Empty when the map doesn't know it. */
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
  const [d, setD] = useState<AddressDraft>(() => { const start = initial ?? draftOf(); return { ...start, street: street || start.street }; });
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
    const v = { ...d, house: cleanText(d.house), floor: cleanText(d.floor), building: cleanText(d.building), landmark: cleanText(d.landmark), street: cleanText(d.street), name: cleanText(d.name), receiver: cleanText(d.receiver) };
    const label = v.kind === 'Other' ? v.name : v.kind;
    const next: AddressErrors = {
      name: label ? undefined : 'Give this address a name',
      house: v.house ? undefined : 'Enter your flat or house number',
      street: v.street ? undefined : 'Enter your street',
      receiver: v.receiver ? undefined : 'Enter a name',
      phone: phoneError(v.phone),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return void focusFirstError(e.currentTarget);
    const line = [v.house, v.floor && `floor ${v.floor}`, v.building, v.street, v.landmark && `near ${v.landmark}`, area.label].filter(Boolean).join(', ');
    const { kind, house, floor, building, landmark } = v;
    onSave({ id: id ?? `address-${Date.now()}`, label, line, pincode: area.pincode, receiver: v.receiver, phone: v.phone, details: { kind, house, floor, building, landmark, street: v.street, area: area.label } });
  };

  return (
    <form className="mn-address" onSubmit={submit} noValidate>
      <div className="mn-address-area">
        <MapPin aria-hidden className="mn-place-icon" />
        <span className="mn-place-text"><span className="mn-place-name">{area.label}</span><span className="mn-place-line">{area.line}</span></span>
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
        <Field full label="Street" error={errors.street}><Input {...text('street')} maxLength={200} /></Field>
        <Field full label="Landmark (optional)"><Input {...text('landmark')} /></Field>
        <Field label="Receiver’s name" error={errors.receiver}><Input autoComplete="name" {...text('receiver')} /></Field>
        <PhoneField size="md" label="Receiver’s phone" error={errors.phone} value={d.phone} onChange={(phone) => change({ phone })} />
      </div>
      <Button type="submit" variant="primary" size="lg" block>Save address</Button>
    </form>
  );
}

/* ---------------------------------------------------------------- MapStep */

/** What the map asks the server and the browser. Every answer can fail with a message for the shopper. */
export interface MapTools {
  /** Places in India that match, without their point. Few a day, so ask only when the person presses Enter. */
  find: (query: string) => Promise<{ id: string; label: string; line: string }[]>;
  pointOf: (id: string) => Promise<MapPoint>;
  /** The middle of a PIN code. */
  pointOfPincode: (pincode: string) => Promise<MapPoint>;
  /** The address under the pin. */
  lookUp: (at: MapPoint) => Promise<{ street: string; area: string; city: string; pincode: string }>;
  /** Where the person is now. */
  detect: () => Promise<MapPoint>;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again.');
/** Closer than this, in degrees: 0.0005 is about 50 m, 0.027 about 3 km. */
const within = (reach: number, a: MapPoint, b?: MapPoint) => b !== undefined && Math.hypot(a.lat - b.lat, a.lng - b.lng) < reach;

export interface MapStepProps {
  area: DeliveryLocation;
  storeFor: (pincode: string) => StoreBranch | undefined;
  search: (query: string) => DeliveryLocation[];
  tools: MapTools;
  /** The area under the pin, and its street ('' when unknown: the person types it). */
  onConfirm: (area: DeliveryLocation, street: string) => void;
}

/**
 * Put the pin on the door: drag the map, search for a place, or go to where you are now. The address is looked up
 * once, on Confirm. When the map or the look-up doesn't work, the picked area is used and the street is typed.
 */
export function MapStep({ area: first, storeFor, search, tools, onConfirm }: MapStepProps) {
  const [area, setArea] = useState(first);
  // Empty until we know where the PIN code is. The map waits for it: another city would be wrong.
  const [center, setCenter] = useState<MapPoint | undefined>(first.at);
  const pin = useRef(center);
  // Only the middle of a PIN code is known: show the neighbourhood, not one building
  const [wide, setWide] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ query: string; places: { id: string; label: string; line: string }[] }>();
  const [busy, setBusy] = useState<'find' | 'locate' | 'confirm'>();
  const [problem, setProblem] = useState('');
  const [noMap, setNoMap] = useState(!hasMap || (!first.at && !first.pincode));
  // The pin was dragged away from the place that is named under the map
  const [moved, setMoved] = useState(false);
  const store = storeFor(area.pincode);
  const typed = query.trim();
  const found = search(query);
  const places = results?.query === typed ? results.places : undefined;

  const run = async (what: NonNullable<typeof busy>, job: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    setProblem('');
    try { await job(); } catch (error) { setProblem(messageOf(error)); }
    setBusy(undefined);
  };
  const put = (next: DeliveryLocation, point: MapPoint) => { const at = { ...point }; setArea({ ...next, at }); setCenter(at); setWide(!next.at); setMoved(false); pin.current = at; setQuery(''); setProblem(''); };
  /** Moves to an area. One we only know the PIN code of is looked up first. */
  const show = (next: DeliveryLocation) => {
    if (next.at) return put(next, next.at);
    const without = () => { setArea(next); setQuery(''); setNoMap(true); };
    if (noMap) return without();
    return void run('find', async () => {
      try {
        put(next, await tools.pointOfPincode(next.pincode));
      } catch (error) {
        if ((error as { code?: string }).code === 'NO_PINCODE' && !storeFor(next.pincode)) throw error;
        without(); // the area is still right, so go on without the map
      }
    });
  };
  // Opened with only a PIN code
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current || center) return;
    begun.current = true;
    if (!noMap) show(first);
    // Only when the step opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const spot = (label: string, line: string, at: MapPoint) => put({ id: 'spot', label, line, pincode: '', at }, at);
  const locate = () => run('locate', async () => { const at = await tools.detect(); spot('Your current location', 'Check that the pin is on your building', at); });
  const find = () => run('find', async () => { const list = await tools.find(typed); setResults({ query: typed, places: list }); });
  const open = (p: { id: string; label: string; line: string }) => run('find', async () => { const at = await tools.pointOf(p.id); spot(p.label, p.line, at); });
  const confirm = () => run('confirm', async () => {
    if (noMap) return onConfirm(area, '');
    const at = pin.current;
    if (!at) return;
    let under: Awaited<ReturnType<MapTools['lookUp']>>;
    try {
      under = await tools.lookUp(at);
    } catch (error) {
      // No answer from the look-up: the area that was picked by name still tells us the store
      if ((error as { code?: string }).code !== 'NO_ADDRESS_HERE' && store && within(0.027, at, area.at)) return onConfirm(area, '');
      throw error;
    }
    if (!storeFor(under.pincode)) throw new Error(`We don’t deliver to ${under.area} (${under.pincode}) yet. Move the pin or choose another area.`);
    onConfirm({ id: `area-${under.pincode}`, label: under.area, line: `${under.city} ${under.pincode}`.trim(), pincode: under.pincode, at }, under.street);
  });

  return (
    <div className="mn-mapstep">
      {noMap && <Alert tone="info" title="The map isn’t available right now" text="Pick your area here. You type your street on the next page." />}
      <div className={cx('mn-mapstep-map', noMap && 'is-off')}>
        {!noMap && !center && !problem && <p className="mn-mapstep-wait" role="status">Finding {first.pincode} on the map…</p>}
        {!noMap && center && <PinMap center={center} zoom={wide ? 14 : 17} onMove={(at) => { if (at.lat !== pin.current?.lat || at.lng !== pin.current.lng) setProblem(''); pin.current = at; setMoved(!within(0.0005, at, area.at)); }} onLocate={locate} locating={busy === 'locate'} onFail={() => setNoMap(true)} />}
        <form role="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) show(found[0]); else if (!noMap && typed.length >= 3) void find(); }}>
          <SearchInput aria-label="Search on the map" placeholder={noMap ? 'Search area or pincode' : 'Search area, building or pincode'} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
          {typed && (
            <ul aria-label="Matching places">
              {found.map((p) => <li key={p.id}><button type="button" onClick={() => show(p)}><MapPin aria-hidden /><span>{p.label}<small>{p.line}</small></span></button></li>)}
              {places?.map((p) => <li key={p.id}><button type="button" onClick={() => open(p)}><MapPin aria-hidden /><span>{p.label}<small>{p.line}</small></span></button></li>)}
              {!noMap && !places && typed.length >= 3 && <li><button type="button" disabled={Boolean(busy)} onClick={find}><Search aria-hidden /><span>{busy === 'find' ? 'Searching…' : `Search the map for “${typed}”`}</span></button></li>}
              {found.length === 0 && (places ? places.length === 0 : noMap || typed.length < 3) && <li role="status">{!noMap && typed.length < 3 ? 'Type at least 3 letters.' : 'No place found. Check the spelling.'}</li>}
            </ul>
          )}
        </form>
      </div>
      {problem && <Alert tone="warning" role="alert" text={problem} />}
      <div className="mn-address-area">
        <MapPin aria-hidden className="mn-place-icon" />
        <span className="mn-place-text" aria-live="polite"><span className="mn-place-name">{moved && !noMap ? 'Pin moved' : area.label}</span><span className="mn-place-line">{moved && !noMap ? 'Confirm to see the address here' : !noMap || store ? area.line : area.pincode ? 'We don’t deliver here yet' : 'Pick your area above'}</span></span>
        {store?.open && (noMap || !moved) && <DeliveryTime minutes={store.etaMinutes} />}
      </div>
      <Button variant="primary" size="lg" block loading={busy === 'confirm'} disabled={noMap ? !store : !center} onClick={confirm}>{noMap ? 'Continue' : 'Confirm location'}</Button>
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
  tools: MapTools;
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
  | { name: 'map'; location: DeliveryLocation }
  | { name: 'details'; location: DeliveryLocation; store?: StoreBranch; street: string }
  | { name: 'not-served'; location: DeliveryLocation }
  | { name: 'missing'; location: DeliveryLocation; store: StoreBranch; products: Product[] };

/**
 * Choose where to deliver: search, use the current location, or tap a saved address. Every place shows its
 * delivery time. Warns before switching to a store that lacks something in the cart, and says so plainly
 * when an area is not served.
 */
export function LocationPicker({ open, onClose, addresses, current, storeFor, search, tools, missingAt, onChange, onSave, person, onLogIn, purpose = 'deliver', editing }: LocationPickerProps) {
  const saving = purpose === 'save';
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [draft, setDraft] = useState<AddressDraft>();
  const [wasOpen, setWasOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  // Google's answers to a search, and whether we are waiting for one
  const [results, setResults] = useState<{ query: string; places: { id: string; label: string; line: string }[] }>();
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState('');
  // Goes up on close, so a late answer from `tools` is ignored.
  const visit = useRef(0);

  const found = search(query);
  const typed = query.trim();
  // Google also knows streets and buildings. Without a map there is no pin to put on them, so only our areas are searched.
  const canFind = hasMap && typed.length >= 3;
  const mapPlaces = canFind && results?.query === typed ? results.places : undefined;
  const count = found.length + (mapPlaces?.length ?? 0);
  const isSaved = (place: DeliveryLocation) => addresses.some((a) => a.id === place.id);

  // An address that is edited opens at its details, with the map one step back
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && editing) {
      setDraft(undefined);
      const known = search(editing.pincode)[0];
      const label = editing.details?.area ?? known?.label ?? editing.pincode;
      setStep({ name: 'details', location: { id: `area-${editing.pincode}`, label, line: known?.at ? known.line : editing.pincode, pincode: editing.pincode, at: known?.at }, store: storeFor(editing.pincode), street: editing.details?.street ?? '' });
    }
  }

  const reset = () => {
    visit.current += 1;
    setDraft(undefined);
    setStep({ name: 'choose' });
    setQuery('');
    setLocating(false);
    setResults(undefined);
    setFinding(false);
    setProblem('');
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
    // What was typed stays, but the street belongs to the new pin
    setDraft((d) => d && { ...d, street });
    if (onSave) setStep({ name: 'details', location, store, street });
    else deliverTo(location, store);
  };
  const useCurrent = async () => {
    const started = visit.current;
    setLocating(true);
    setProblem('');
    try {
      const at = await tools.detect();
      if (visit.current !== started) return;
      setStep({ name: 'map', location: { id: 'spot', label: 'Your current location', line: 'Check that the pin is on your building', pincode: '', at } });
    } catch (error) {
      if (visit.current !== started) return;
      setProblem(messageOf(error));
    }
    setLocating(false);
  };

  const ask = async (job: (stillHere: () => boolean) => Promise<void>) => {
    if (finding) return;
    const started = visit.current;
    const stillHere = () => visit.current === started;
    setFinding(true);
    setProblem('');
    try { await job(stillHere); } catch (error) { if (stillHere()) setProblem(messageOf(error)); }
    if (stillHere()) setFinding(false);
  };
  const find = () => ask(async (stillHere) => { const places = await tools.find(typed); if (stillHere()) setResults({ query: typed, places }); });
  const openPlace = (p: { id: string; label: string; line: string }) => ask(async (stillHere) => {
    const at = await tools.pointOf(p.id);
    if (stillHere()) setStep({ name: 'map', location: { id: 'spot', label: p.label, line: p.line, pincode: '', at } });
  });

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
          <form role="search" onSubmit={(e) => { e.preventDefault(); if (found[0]) pick(found[0]); else if (canFind && !mapPlaces) void find(); }}>
            <SearchInput aria-label="Search for a location" placeholder={hasMap ? 'Search area, building or pincode' : 'Search area or pincode'} autoComplete="off" value={query} onChange={(e) => { setQuery(e.target.value); setProblem(''); }} />
          </form>
          {typed ? (
            <>
              {found.length > 0 && list(found, 'Matching areas')}
              {mapPlaces && mapPlaces.length > 0 && (
                <ul className="mn-places" aria-label="Places on the map">
                  {mapPlaces.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="mn-place" disabled={finding} onClick={() => openPlace(p)}>
                        <MapPin aria-hidden className="mn-place-icon" />
                        <span className="mn-place-text"><span className="mn-place-name"><span className="u-truncate">{p.label}</span></span><span className="mn-place-line" title={p.line}>{p.line}</span></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {canFind && !mapPlaces && <Button block icon={Search} loading={finding} onClick={find}><span className="u-truncate">Search the map for “{typed}”</span></Button>}
              {problem && <Alert tone="warning" role="alert" text={problem} />}
              <p className={count || (canFind && !mapPlaces) ? 'u-sr' : 'mn-picker-none'} role="status">
                {count ? `${plural(count, 'place')} found` : canFind && !mapPlaces ? '' : hasMap && !canFind ? 'Type at least 3 letters.' : 'No place found. Check the spelling, or type your 6-digit pincode.'}
              </p>
            </>
          ) : (
            <>
              {hasMap && <Button block icon={LocateFixed} loading={locating} onClick={useCurrent}>Use my current location</Button>}
              {problem && <Alert tone="warning" role="alert" text={problem} />}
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
      {step.name === 'map' && <MapStep area={step.location} storeFor={storeFor} search={search} tools={tools} onConfirm={confirm} />}
      {step.name === 'details' && (
        <AddressForm
          area={step.location}
          street={step.street}
          id={editing?.id}
          initial={draft ?? draftOf(editing, person, addresses.some((a) => placeKind(a) === 'Home') ? 'Other' : 'Home')}
          onDraft={setDraft}
          onBack={() => setStep({ name: 'map', location: step.location })}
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
          {!step.store.open && <Alert tone="warning" title={closedTitle(step.store)} text={step.store.paused ? 'You can save the address now and order a little later.' : `You can order from ${step.store.opensAt}.`} />}
        </div>
      )}
    </Modal>
    {discard}
    </>
  );
}
