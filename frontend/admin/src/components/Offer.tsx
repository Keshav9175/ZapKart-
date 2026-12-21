import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CircleStop, Copy, Pause, Pencil, Play, TicketPercent, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Checkbox, CouponItem, couponTerms, DatePicker, Drawer, Field, Input, MenuItem, plural, TimePicker, useToast } from '@/zapkart';
import { ApiError } from '@/api/client';
import { useFailure } from '@admin/api/access';
import { deleteOffer, endOffer, formField, pauseOffer, resumeOffer, updateOffer } from '@admin/api/offers';
import { offerErrors, offerStatusInfo, type OfferErrors } from '@admin/data/offers';
import type { Offer } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useOffers } from '@admin/state/offers';
import { useSession } from '@admin/state/Session';
import { ConfirmDialog } from './Dialogs';
import { RowMenu } from './RowMenu';
import { dayKey } from './StoreFields';
import { differs, useUnsavedPanel } from './Unsaved';

export function OfferStatusTag({ offer }: { offer: Offer }) {
  const { statusOf } = useOffers();
  const now = useNow();
  const status = statusOf(offer);
  const { label, tone } = offerStatusInfo[status];
  return <Badge tone={tone}>{status === 'ended' && offer.endsAt > now ? 'Fully used' : label}</Badge>;
}

/** A code that opens its offer, for people who may see offers. */
export function OfferCode({ code }: { code: string }) {
  const { offers } = useAdmin();
  const { can } = useSession();
  const offer = offers.find((o) => o.code === code);
  return offer && can('offers.view') ? <Link to={`/offers/${offer.id}`}>{code}</Link> : <>{code}</>;
}

/** How the coupon looks in the website cart: in the list, and after it is used. */
export function OfferPreview({ offer }: { offer: Offer }) {
  const { categories } = useAdmin();
  const shown = { ...offer, code: offer.code || 'YOURCODE' };
  return (
    <div className="adm-stack adm-offer-preview" inert>
      <div>
        <span className="mn-caption">{offer.hidden ? 'Not in the list. Shoppers type the code.' : 'In the coupon list'}</span>
        {!offer.hidden && <ul className="mn-coupon-list"><li><CouponItem coupon={shown} note={couponTerms(shown, (id) => categories.find((c) => c.id === id)?.name ?? id)} /></li></ul>}
      </div>
      <div>
        <span className="mn-caption">After they use it</span>
        <div className="mn-coupon"><TicketPercent aria-hidden /><span><b>{shown.code}</b> applied</span><Button size="sm" variant="ghost">Remove</Button></div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Fields */

interface FieldsProps { value: Offer; onChange: (patch: Partial<Offer>) => void; errors: OfferErrors }

export const digits = (v: string) => Number(v.replace(/\D/g, '').slice(0, 6));
const pad = (n: number) => String(n).padStart(2, '0');
const withDay = (at: number, day: Date) => { const d = new Date(at); d.setFullYear(day.getFullYear(), day.getMonth(), day.getDate()); return d.getTime(); };
const withTime = (at: number, time: string) => { const [h, m] = time.split(':').map(Number); return new Date(at).setHours(h, m, 0, 0); };
const timeText = (at: number) => { const d = new Date(at); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** A day and a time, side by side. */
export function MomentFields({ what, at, onChange, error }: { what: 'Starts' | 'Ends'; at: number; onChange: (at: number) => void; error?: string }) {
  const now = useNow();
  return (
    <>
      <Field label={`${what} on`} error={error}><DatePicker value={new Date(at)} today={new Date(now)} isDateDisabled={(d) => dayKey(d) < dayKey(new Date(now))} onChange={(d) => onChange(withDay(at, d))} /></Field>
      <Field label={`${what} at`}><TimePicker value={timeText(at)} onChange={(t) => onChange(withTime(at, t))} /></Field>
    </>
  );
}

export function LimitFields({ value: d, onChange, errors }: FieldsProps) {
  const number = (key: 'totalUses' | 'perShopper') => <Input inputMode="numeric" placeholder="No limit" value={d[key] ?? ''} onChange={(e) => onChange({ [key]: /\d/.test(e.target.value) ? digits(e.target.value) : undefined })} />;
  return (
    <>
      <Field label="Total uses" error={errors.totalUses}>{number('totalUses')}</Field>
      <Field label="Uses per shopper" error={errors.perShopper}>{number('perShopper')}</Field>
      <div className="is-full"><Checkbox label="New shoppers only" checked={!!d.newOnly} onChange={(e) => onChange({ newOnly: e.target.checked || undefined })} /></div>
    </>
  );
}

/** An offer that was used keeps its code and discount. Only the end and the limits can change. */
function UsedOfferPanel({ offer, uses, onClose, onCopy }: { offer: Offer; uses: number; onClose: () => void; onCopy: () => void }) {
  const { offers, putOffer } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  const now = useNow();
  const [d, setD] = useState(offer);
  const [errors, setErrors] = useState<OfferErrors>({});
  const [busy, setBusy] = useState(false);
  const { close, dialog } = useUnsavedPanel(differs(d, offer), onClose);
  const change = (patch: Partial<Offer>) => { setD({ ...d, ...patch }); setErrors({}); };
  const save = async () => {
    const e = offerErrors(d, offers, uses, now, { stores: false, categories: false });
    setErrors(e);
    if (Object.keys(e).length || busy) return;
    setBusy(true);
    try {
      putOffer(await updateOffer(d));
      toast({ title: 'Offer saved', text: d.code });
      onClose();
    } catch (error) {
      const field = error instanceof ApiError ? formField(error.field) : undefined;
      if (field) setErrors({ [field]: (error as Error).message });
      else { const text = failed(error); if (text) toast({ title: 'Couldn’t save the offer', text, tone: 'danger' }); }
    } finally {
      setBusy(false);
    }
  };
  return (
    <><Drawer open onClose={close} title={`Edit ${offer.code}`} footer={<><Button variant="primary" loading={busy} onClick={() => void save()}>Save offer</Button><Button onClick={close}>Cancel</Button></>}>
      <div className="adm-form adm-drawer">
        <Alert tone="neutral" title={uses ? `Used ${plural(uses, 'time')}` : 'Used by an order before'} text="The code and the discount can’t change any more. Copy the offer to change them." actions={<Button size="sm" icon={Copy} onClick={onCopy}>Copy offer</Button>} />
        <div className="mn-form-grid">
          <MomentFields what="Ends" at={d.endsAt} error={errors.ends} onChange={(endsAt) => change({ endsAt })} />
          <LimitFields value={d} errors={errors} onChange={change} />
        </div>
      </div>
    </Drawer>{dialog}</>
  );
}

/* ----------------------------------------------------------------- Actions */

type Job = 'edit' | 'pause' | 'resume' | 'end' | 'delete';

/** Everything a person can do to an offer, with the questions behind it. `onGone` runs when it is deleted. */
export function useOfferActions(onGone?: () => void) {
  const { putOffer, removeOffer } = useAdmin();
  const { usedOf, statusOf } = useOffers();
  const { can } = useSession();
  const { toast } = useToast();
  const failed = useFailure();
  const now = useNow();
  const go = useNavigate();
  const [job, setJob] = useState<{ kind: Job; offer: Offer } | null>(null);
  const [shown, setShown] = useState(job);
  // Keeps the words in place while a question closes
  if (job && job !== shown) setShown(job);
  const close = () => setJob(null);
  const may = can('offers.edit');
  const o = shown?.offer;
  const copy = (x: Offer) => go(`/offers/new?copy=${x.id}`);
  /** An ended offer stays as it was. To run it again, copy it. */
  const canEdit = (x: Offer) => may && x.endsAt > now;
  const edit = (x: Offer) => { if (x.locked) setJob({ kind: 'edit', offer: x }); else go(`/offers/${x.id}/edit`); };
  /** Sends one change to the server; the answer replaces the offer on screen. */
  const run = async (x: Offer, send: (id: string) => Promise<Offer>, done: Parameters<typeof toast>[0]) => {
    try {
      putOffer(await send(x.id));
      toast(done);
    } catch (error) {
      const text = failed(error);
      if (text) toast({ title: `Couldn’t change ${x.code}`, text, tone: 'danger' });
    }
  };
  const remove = async (x: Offer) => {
    try {
      await deleteOffer(x.id);
      onGone?.();
      removeOffer(x.id);
      toast({ title: `${x.code} deleted`, tone: 'info' });
    } catch (error) {
      const text = failed(error);
      if (text) toast({ title: `Couldn’t delete ${x.code}`, text, tone: 'danger' });
    }
  };
  const toggle = (x: Offer) => setJob({ kind: x.paused ? 'resume' : 'pause', offer: x });
  const running = (x: Offer) => statusOf(x) !== 'ended';

  const menu = (x: Offer, short?: boolean) => may && (
    <RowMenu label={`Actions for ${x.code}`}>
      {!short && canEdit(x) && <MenuItem icon={Pencil} onClick={() => edit(x)}>Edit</MenuItem>}
      {!short && running(x) && <MenuItem icon={x.paused ? Play : Pause} onClick={() => toggle(x)}>{x.paused ? 'Resume' : 'Pause'}</MenuItem>}
      <MenuItem icon={Copy} onClick={() => copy(x)}>Copy</MenuItem>
      {running(x) && <MenuItem icon={CircleStop} onClick={() => setJob({ kind: 'end', offer: x })}>End now</MenuItem>}
      {!x.locked && <MenuItem icon={Trash2} danger onClick={() => setJob({ kind: 'delete', offer: x })}>Delete</MenuItem>}
    </RowMenu>
  );
  const ask = (kind: Job) => ({ open: job?.kind === kind, onClose: close });
  const dialogs = (
    <>
      {job?.kind === 'edit' && <UsedOfferPanel offer={job.offer} uses={usedOf(job.offer)} onClose={close} onCopy={() => { close(); copy(job.offer); }} />}
      <ConfirmDialog {...ask('pause')} icon={Pause} danger={false} title={`Pause ${o?.code}?`} confirm="Pause offer" cancel="Go back" text="Shoppers can’t use it until you resume it. Orders already placed keep their discount." onConfirm={() => { if (o) void run(o, pauseOffer, { title: `${o.code} is paused`, tone: 'info' }); }} />
      <ConfirmDialog {...ask('resume')} icon={Play} danger={false} title={`Resume ${o?.code}?`} confirm="Resume offer" cancel="Go back" text={o && o.startsAt > now ? 'It starts on its start date.' : 'Shoppers can use it again right away.'} onConfirm={() => { if (o) void run(o, resumeOffer, { title: `${o.code} is running again` }); }} />
      <ConfirmDialog {...ask('end')} icon={CircleStop} title={`End ${o?.code} now?`} confirm="End offer" text="Shoppers can’t use it any more. It can’t be started again, but you can copy it." onConfirm={() => { if (o) void run(o, endOffer, { title: `${o.code} has ended`, tone: 'info' }); }} />
      <ConfirmDialog {...ask('delete')} icon={Trash2} title={`Delete ${o?.code}?`} confirm="Delete offer" text="No order has used it. This can’t be undone." onConfirm={() => { if (o) void remove(o); }} />
    </>
  );
  return { menu, dialogs, edit, toggle, canEdit, running, may };
}
