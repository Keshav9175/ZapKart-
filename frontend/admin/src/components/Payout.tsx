import { useState, type ReactNode } from 'react';
import { BanknoteArrowUp, Download, Pause, Play, Diff, X } from 'lucide-react';
import { Alert, Badge, Button, DatePicker, Field, IconBox, Input, InputGroup, MenuItem, Modal, rupees, SegmentedControl, useToast } from '@/zapkart';
import { bankMissing, money, payoutStatusInfo, rateOf, signed, weekText, type Payout } from '@admin/data/payouts';
import { ApiError } from '@/api/client';
import { adjustPayout, getPayout, holdPayout, payPayout, releasePayout, removeAdjustment, toPayout, type ApiPayout } from '@admin/api/payouts';
import { downloadCsv } from '@admin/data/csv';
import { useFailure } from '@admin/api/access';
import { maskAccount } from '@admin/data/storeForm';
import type { Adjustment, Partner } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { usePayoutCall } from '@admin/state/payouts';
import { useSession } from '@admin/state/Session';
import { ConfirmDialog, ReasonDialog } from './Dialogs';
import { Amounts } from './Order';
import { RowMenu } from './RowMenu';
import { dayKey } from './StoreFields';
import { OwnerPanel } from './StorePanel';

export function PayoutStatusTag({ payout: p }: { payout: Payout }) {
  const { label, tone } = payoutStatusInfo[p.status];
  return <Badge tone={tone}>{p.status === 'none' && p.amount < 0 ? 'Moved to next week' : label}</Badge>;
}

/** "Add the IFSC and cancelled cheque." Shown when money can't be sent yet. */
export function MissingBankAlert({ partner, onAdd }: { partner: Partner; onAdd: () => void }) {
  const { can, role } = useSession();
  const missing = bankMissing(partner);
  if (!missing.length) return null;
  const what = missing.join(' and ');
  return (
    <Alert
      tone="danger" title="Bank details are missing"
      text={role.scope === 'store' ? `We need your ${what} before we can pay you.` : `The ${what} ${missing.length > 1 ? 'are' : 'is'} missing, so this can’t be marked as paid.${can('partners.manage') ? '' : ` Ask an admin to add ${missing.length > 1 ? 'them' : 'it'}.`}`}
      actions={can('partners.manage') && <Button size="sm" onClick={onAdd}>Add bank details</Button>}
    />
  );
}

/** The calculation, line by line. */
export function PayoutSum({ payout: p, onRemove }: { payout: Payout; onRemove?: (a: Adjustment) => void }) {
  const rows: [ReactNode, ReactNode][] = [
    ['Items sold', rupees(p.sold)],
    ['Item refunds', money(-p.refunds)],
    [`Commission, ${p.rate}% of ${money(p.sold - p.refunds)}`, signed(-p.commission).replace('+', p.commission < 0 ? '+' : '')],
    ...p.adjustments.map((a): [ReactNode, ReactNode] => [<span className="adm-adjust">{a.reason}{onRemove && <Button size="sm" variant="ghost" iconOnly icon={X} aria-label={`Remove ${a.reason}`} onClick={() => onRemove(a)} />}</span>, signed(a.amount)]),
    ...(p.carried ? [['Moved from the week before', money(p.carried)] as [ReactNode, ReactNode]] : []),
  ];
  return (
    <>
      <Amounts rows={rows} total={[p.status === 'paid' ? 'Paid' : p.status === 'week' ? 'So far' : p.amount < 0 ? 'Below zero' : 'To pay', money(p.amount)]} />
      {p.amount < 0 && p.status !== 'paid' && <p className="adm-sum-note">Nothing is paid for this week. {money(p.amount)} moves to the next one.</p>}
    </>
  );
}

/* ----------------------------------------------------------------- Dialogs */

function PayDialog({ payout: p, onClose }: { payout: Payout; onClose: () => void }) {
  const call = usePayoutCall();
  const failed = useFailure();
  const { toast } = useToast();
  const now = useNow();
  const [on, setOn] = useState(() => new Date(now));
  const [ref, setRef] = useState('');
  const [error, setError] = useState<{ ref?: string; on?: string; other?: string }>({});
  const [busy, setBusy] = useState(false);
  const submit = () => {
    const code = ref.trim();
    if (code.length < 6) { setError({ ref: 'Write the number from the bank. It has at least 6 letters or numbers.' }); return; }
    setBusy(true);
    // The server checks the number is new, the date, the bank details and that it is still due
    call(() => payPayout(p.id, dayKey(on), code))
      .then(() => { toast({ title: `${rupees(p.toPay)} marked as paid`, text: p.partner.name }); onClose(); })
      .catch((e: unknown) => {
        const text = failed(e);
        const field = e instanceof ApiError ? e.field : undefined;
        if (text) setError(field === 'reference' ? { ref: text } : field === 'paidOn' ? { on: text } : { other: text });
        setBusy(false);
      });
  };
  return (
    <Modal
      open onClose={onClose} title="Mark as paid" description="Send the money from the bank first. After this the payout can’t change." icon={<IconBox size="lg" tone="primary" icon={BanknoteArrowUp} />}
      footer={<><Button onClick={onClose}>Go back</Button><Button variant="primary" loading={busy} onClick={submit}>Mark as paid</Button></>}
    >
      <div className="adm-stack">
        <Amounts rows={[['Owner', p.partner.name], ['Week', weekText(p.week)], ['Bank account', `${maskAccount(p.partner.bank.account)}, ${p.partner.bank.ifsc}`]]} total={['Amount', rupees(p.toPay)]} />
        <div className="mn-form-grid">
          <Field label="Payment date" required error={error.on}><DatePicker value={on} today={new Date(now)} isDateDisabled={(d) => dayKey(d) > dayKey(new Date(now)) || d.getTime() < p.week + 7 * 86_400_000} onChange={(d) => { setOn(d); setError({}); }} /></Field>
          <Field label="Bank reference number" required error={error.ref}><Input value={ref} maxLength={24} autoComplete="off" onChange={(e) => { setRef(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); setError({}); }} /></Field>
        </div>
        {error.other && <Alert tone="danger" title="Couldn’t mark it as paid" text={error.other} />}
      </div>
    </Modal>
  );
}

function AdjustDialog({ payout: p, onClose }: { payout: Payout; onClose: () => void }) {
  const call = usePayoutCall();
  const failed = useFailure();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [way, setWay] = useState('add');
  // Typed as text so "20." and "20.5" stay while typing; at most 2 digits after the dot
  const [text, setText] = useState('');
  const value = Number(text) || 0;
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ value?: string; reason?: string }>({});
  const amount = way === 'add' ? value : -value;
  const submit = () => {
    const e = { value: !value ? 'Add an amount.' : value > 100000 ? 'At most ₹1,00,000 at a time.' : undefined, reason: reason.trim() ? undefined : 'Write a short reason. The owner sees it.' };
    setErrors(e);
    if (e.value || e.reason) return;
    setBusy(true);
    call(() => adjustPayout(p.id, amount, reason.trim()))
      .then(() => { toast({ title: 'Adjustment added', text: `${signed(amount)} for ${p.partner.name}` }); onClose(); })
      .catch((e: unknown) => { const message = failed(e); if (message) setProblem(message); setBusy(false); });
  };
  return (
    <Modal open onClose={onClose} title="Add an adjustment" icon={<IconBox size="lg" tone="primary" icon={Diff} />} footer={<><Button onClick={onClose}>Go back</Button><Button variant="primary" loading={busy} onClick={submit}>Add adjustment</Button></>}>
      <div className="adm-stack">
        <SegmentedControl aria-label="Add or take off" value={way} onChange={setWay} options={[{ value: 'add', label: 'Add money' }, { value: 'less', label: 'Take money off' }]} />
        <div className="mn-form-grid">
          <Field label="Amount" required error={errors.value}><InputGroup before="₹" inputMode="decimal" value={text} onChange={(e) => { const t = e.target.value.replace(/[^\d.]/g, ''); if (/^\d{0,6}(\.\d{0,2})?$/.test(t)) { setText(t); setErrors({}); } }} /></Field>
          <Field label="Reason" required error={errors.reason}><Input value={reason} maxLength={60} placeholder="Freezer repair" onChange={(e) => { setReason(e.target.value); setErrors({}); }} /></Field>
        </div>
        <Amounts rows={[['Payout now', money(p.amount)], ['Adjustment', value ? signed(amount) : rupees(0)]]} total={['Payout after', money(p.amount + amount)]} />
        {problem && <Alert tone="danger" title="Couldn’t add it" text={problem} />}
      </div>
    </Modal>
  );
}

/* ----------------------------------------------------------------- Actions */

type Job = 'pay' | 'hold' | 'release' | 'adjust' | 'remove' | 'bank';

/** Everything Accounts can do to a payout, with the questions behind it. */
export function usePayoutActions() {
  const { partners, stores } = useAdmin();
  const { can, role } = useSession();
  const { toast } = useToast();
  const call = usePayoutCall();
  const failed = useFailure();
  /** Runs an action from a question that has closed already: a toast says how it went. */
  const quick = (run: () => Promise<ApiPayout>, done: { title: string; text?: string; tone?: 'info' }, fail: string) =>
    void call(run).then(() => toast(done), (e: unknown) => { const text = failed(e); if (text) toast({ title: fail, text, tone: 'danger' }); });
  const [job, setJob] = useState<{ kind: Job; payout: Payout; item?: Adjustment } | null>(null);
  const [shown, setShown] = useState(job);
  // Keeps the words in place while a question closes
  if (job && job !== shown) setShown(job);
  const close = () => setJob(null);
  const ask = (kind: Job, payout: Payout, item?: Adjustment) => setJob({ kind, payout, item });
  const may = can('payouts.pay');
  const waiting = (p: Payout) => p.status === 'due' || p.status === 'overdue';
  const can_ = {
    pay: (p: Payout) => may && waiting(p),
    hold: (p: Payout) => may && waiting(p),
    release: (p: Payout) => may && p.status === 'hold',
    adjust: (p: Payout) => may && p.status !== 'paid',
  };
  const ready = (p: Payout) => bankMissing(p.partner).length === 0;
  const storeName = (id: string) => stores.find((x) => x.id === id)?.name ?? id;
  const when = (at: number) => new Date(at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  /** One payout as a CSV file: how it adds up, then its orders and refunds (fetched, as the list has none). */
  const statement = (shown: Payout) => {
    getPayout(shown.id).then((api) => {
      const p = toPayout(api, partners);
      downloadCsv(`zapkart-payout-${p.id}.csv`, [
        ['Payout', p.id], ['Owner', p.partner.name], ['Week', weekText(p.week)], ['Status', payoutStatusInfo[p.status].label], [],
        ['Items sold', p.sold], ['Item refunds', -p.refunds], [`Commission, ${p.rate}%`, -p.commission],
        ...p.adjustments.map((a) => [`Adjustment: ${a.reason}`, a.amount]),
        ...(p.carried ? [['Moved from the week before', p.carried]] : []),
        [p.status === 'paid' ? 'Paid' : 'Amount', p.amount],
        ...(p.paid ? [['Paid on', p.paid.on], ['Bank reference', p.paid.ref]] : []), [],
        ['Order', 'Store', 'Delivered', 'Items sold (₹)'], ...p.orders.map((o) => [o.id, storeName(o.storeId), when(o.deliveredAt), o.items]), [],
        ['Refund on order', 'Store', 'Refunded', 'Taken off (₹)'], ...p.refundList.map((r) => [r.orderId, storeName(r.storeId), when(r.at), r.items]),
      ]);
    }, (e: unknown) => { const text = failed(e); if (text) toast({ title: 'The statement wasn’t made', text, tone: 'danger' }); });
  };
  /** The payouts in a list, one row each. */
  const download = (list: Payout[]) => downloadCsv('zapkart-payouts.csv', [
    ['Payout', 'Owner', 'Week', 'Items sold (₹)', 'Refunds (₹)', 'Commission (₹)', 'Adjustments (₹)', 'Moved from before (₹)', 'Amount (₹)', 'To pay (₹)', 'Due', 'Status'],
    ...list.map((p) => [p.id, p.partner.name, weekText(p.week), p.sold, p.refunds, p.commission, p.adjusted, p.carried, p.amount, p.toPay, new Date(p.due).toLocaleDateString('en-IN'), payoutStatusInfo[p.status].label]),
  ]);

  const menu = (p: Payout) => (
    <RowMenu label={`Actions for ${p.partner.name}, ${weekText(p.week)}`}>
      {can_.pay(p) && <MenuItem icon={BanknoteArrowUp} disabled={!ready(p)} description={ready(p) ? undefined : 'No bank details'} onClick={() => ask('pay', p)}>Mark as paid</MenuItem>}
      {can_.hold(p) && <MenuItem icon={Pause} onClick={() => ask('hold', p)}>Put on hold</MenuItem>}
      {can_.release(p) && <MenuItem icon={Play} onClick={() => ask('release', p)}>Release</MenuItem>}
      {can_.adjust(p) && <MenuItem icon={Diff} onClick={() => ask('adjust', p)}>Add adjustment</MenuItem>}
      <MenuItem icon={Download} onClick={() => statement(p)}>Download statement</MenuItem>
    </RowMenu>
  );
  const p = shown?.payout;
  const is = (kind: Job) => ({ open: job?.kind === kind, onClose: close });
  const owner = partners.find((x) => x.id === p?.partnerId);
  const dialogs = (
    <>
      {job?.kind === 'pay' && <PayDialog payout={job.payout} onClose={close} />}
      {job?.kind === 'adjust' && <AdjustDialog payout={job.payout} onClose={close} />}
      {job?.kind === 'bank' && owner && <OwnerPanel owner={owner} onClose={close} />}
      <ReasonDialog
        {...is('hold')} icon={Pause} danger={false} title="Put this payout on hold?" label="Why?" confirm="Put on hold" text={`${p?.partner.name} sees the reason. Nothing is paid until you release it.`}
        reasons={['Bank details need a check', 'Sales need a check', 'Owner asked us to wait']} onConfirm={(reason) => { if (p) quick(() => holdPayout(p.id, reason), { title: 'Payout is on hold', text: p.partner.name, tone: 'info' }, 'The payout wasn’t put on hold'); }}
      />
      <ConfirmDialog {...is('release')} icon={Play} danger={false} title="Release this payout?" confirm="Release" cancel="Go back" text={p && `${money(p.amount)} for ${p.partner.name} goes back to the payouts to pay.`} onConfirm={() => { if (p) quick(() => releasePayout(p.id), { title: 'Payout released', text: p.partner.name }, 'The payout wasn’t released'); }} />
      <ConfirmDialog
        {...is('remove')} icon={X} title="Remove this adjustment?" confirm="Remove" text={shown?.item && `${shown.item.reason}, ${signed(shown.item.amount)}.`}
        onConfirm={() => { const a = shown?.item; if (p && a) quick(() => removeAdjustment(p.id, a.id), { title: 'Adjustment removed', tone: 'info' }, 'The adjustment wasn’t removed'); }}
      />
    </>
  );
  return { menu, dialogs, ask, can: can_, ready, statement, download, owner: role.scope === 'store' };
}

/** "15%, the usual rate" or "12%, their own rate". */
export function RateText({ partner }: { partner: Partner }) {
  const { settings } = useAdmin();
  return <>{rateOf(partner, settings)}%{partner.commission === undefined ? ', the usual rate' : ', their own rate'}</>;
}
