import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Check, PackagePlus, RotateCcw, X } from 'lucide-react';
import { Alert, Badge, Button, Field, IconBox, Modal, rupees, SegmentedControl, useToast } from '@/zapkart';
import { ago } from '@admin/data/clock';
import { canReplace, fixedOf, fixNames, fixStateInfo, fixText, givenSoFar, isGone, leftLines, overLimit, refundAmount, refundTo, replaceProblem, valueOf, waitingFix } from '@admin/data/support';
import { useFailure } from '@admin/api/access';
import type { Fix, Order, OrderLine, Ticket } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { ConfirmDialog, ReasonDialog } from './Dialogs';
import { LinePicker } from './LinePicker';
import { Amounts } from './Order';

export interface GiveBackDialogProps {
  order: Order;
  /** The ticket it belongs to. Its items are chosen already. */
  ticket?: Ticket;
  kind: Fix['kind'];
  onClose: () => void;
}

/**
 * Refund or replace. The only place where money or items are given back, for orders and tickets alike.
 * Shows the exact amount first. Above the limit it becomes a request for an admin.
 */
export function GiveBackDialog({ order, ticket, kind: first, onClose }: GiveBackDialogProps) {
  const { products, settings, inventory, stores, giveBack } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const failed = useFailure();
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState(first);
  const cancelled = order.status === 'cancelled';
  const [whole, setWhole] = useState(cancelled);
  const clip = (lines: OrderLine[]) => lines.map((l) => ({ ...l, quantity: Math.min(l.quantity, fixedOf(order, order.lines.find((x) => x.productId === l.productId && x.packId === l.packId) ?? l).left) })).filter((l) => l.quantity > 0);
  // What the shopper told us about, without the part this ticket already made good
  const asked = clip((ticket?.lines ?? []).map((l) => ({ ...l, quantity: l.quantity - (order.fixes ?? []).filter((f) => f.ticketId === ticket?.id && f.state !== 'declined').flatMap((f) => f.lines).filter((x) => x.productId === l.productId && x.packId === l.packId).reduce((n, x) => n + x.quantity, 0) })));
  const [lines, setLines] = useState<OrderLine[]>(asked);
  const [error, setError] = useState('');

  const refund = kind === 'refund';
  const store = stores.find((s) => s.id === order.storeId);
  const problem = refund ? undefined : replaceProblem(order, asked, inventory, products, store);
  // Items that are out of stock can't be sent again
  const chosen = refund ? lines : lines.filter((l) => !isGone(order, l, inventory));
  const sum = refundAmount(order, lines, whole, products, settings);
  const amount = refund ? sum.total : valueOf(chosen, products);
  const before = givenSoFar(order);
  const waits = overLimit(order, amount, settings) && !can('refunds.approve');
  const blocked = !refund && (store?.status !== 'open' || order.lines.every((l) => fixedOf(order, l).left === 0 || isGone(order, { ...l, quantity: 1 }, inventory)));
  const thing = refund ? 'refund' : 'replacement';

  // The server works out the amount again and decides whether it waits; the message follows its answer
  const submit = () => {
    if (!(refund && whole) && chosen.length === 0) { setError('Choose at least one item.'); return; }
    if (busy) return;
    setBusy(true);
    giveBack(order.id, { kind, lines: refund && whole ? leftLines(order) : chosen, whole: refund && whole ? true : undefined, ticketId: ticket?.id })
      .then((fix) => {
        const sent = fix?.amount ?? amount;
        toast(fix?.state === 'waiting' ? { title: 'Sent for approval', text: `An admin has to approve this ${thing}.`, tone: 'info' } : refund ? { title: `Refunded ${rupees(sent)}`, text: order.id } : { title: 'Replacement created', text: `${store?.name} can pack it now.` });
        onClose();
      })
      .catch((e: unknown) => { const text = failed(e); if (text) setError(text); })
      .finally(() => setBusy(false));
  };

  return (
    <Modal
      open onClose={onClose} title={refund ? `Refund ${order.id}` : `Replace items from ${order.id}`} className="adm-give" icon={<IconBox size="lg" tone="primary" icon={refund ? RotateCcw : PackagePlus} />}
      footer={<><Button onClick={onClose}>Go back</Button><Button variant="primary" disabled={blocked} loading={busy} onClick={submit}>{waits ? 'Ask for approval' : refund ? (amount ? `Refund ${rupees(amount)}` : 'Refund') : 'Send replacement'}</Button></>}
    >
      <div className="adm-stack">
        {problem && <Alert tone="warning" title={problem} text="Offer a refund instead." actions={<Button size="sm" onClick={() => { setKind('refund'); setWhole(false); setLines(asked); setError(''); }}>Refund instead</Button>} />}
        {refund && !cancelled && <SegmentedControl aria-label="What to refund" value={whole ? 'whole' : 'some'} onChange={(v) => { setWhole(v === 'whole'); setError(''); }} options={[{ value: 'some', label: 'Chosen items' }, { value: 'whole', label: before ? 'Everything left' : 'Whole order' }]} />}
        {!(refund && whole) && (
          <Field label={refund ? 'Items to refund' : 'Items to send again'} group error={error || undefined}>
            <LinePicker
              order={order} value={chosen} onChange={(next) => { setLines(next); setError(''); }}
              limit={(l) => {
                const { refunded, replaced, left } = fixedOf(order, l);
                if (left === 0) return { max: 0, note: refunded >= replaced ? 'Already refunded' : 'Already replaced' };
                if (!refund && isGone(order, { ...l, quantity: 1 }, inventory)) return { max: 0, note: <span className="adm-bad">Out of stock</span> };
                // Unknown stock (role can't see stock): up to what's left; the server checks stock when it makes the replacement
                return { max: refund ? left : Math.min(left, inventory[order.storeId]?.[`${l.productId}/${l.packId}`]?.stock ?? left) };
              }}
            />
          </Field>
        )}
        {refund ? (
          <Amounts
            rows={[['Items', rupees(sum.items)], ...(sum.coupon ? [[`Coupon ${order.coupon?.code}`, `−${rupees(sum.coupon)}`]] as [string, string][] : []), ...(whole ? [['Delivery', sum.delivery ? rupees(sum.delivery) : 'Free'], ['Handling', rupees(sum.handling)]] as [string, string][] : [])]}
            total={[`Back to their ${refundTo(order)}`, rupees(sum.total)]}
          />
        ) : <Amounts rows={[['Worth', rupees(amount)]]} total={['Shopper pays', 'Free']} />}
        {waits && <Alert tone="info" title="This needs an admin’s approval" text={`Refunds and replacements above ${rupees(settings.refundLimit)} on one order need approval.${before ? ` This order already has ${rupees(before)}.` : ''}`} />}
        {error && (refund && whole) && <Alert tone="danger" title="Couldn’t do this" text={error} />}
      </div>
    </Modal>
  );
}

/** Says that a refund or replacement waits for an admin. Admins can answer it right here. */
export function ApprovalAlert({ order }: { order: Order }) {
  const { decideFix, inventory, products, stores } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const failed = useFailure();
  const fail = (title: string) => (e: unknown) => { const text = failed(e); if (text) toast({ title, text, tone: 'danger' }); };
  const now = useNow();
  const [ask, setAsk] = useState<'yes' | 'no' | null>(null);
  const fix = waitingFix(order);
  // Kept while the question closes
  const [shown, setShown] = useState(fix);
  if (fix && fix !== shown) setShown(fix);
  if (!fix && !ask) return null;
  const f = fix ?? shown!;
  const refund = f.kind === 'refund';
  const problem = refund ? undefined : replaceProblem(order, f.lines, inventory, products, stores.find((s) => s.id === order.storeId));
  const name = refund ? `Refund of ${rupees(f.amount)}` : `Replacement worth ${rupees(f.amount)}`;
  return (
    <>
      {fix && (
        <Alert
          tone="warning" title={`${name} needs approval`} text={<>{fixNames(f, order, products)}. {f.askedBy} asked {ago(f.askedAt, now).toLowerCase()}.{problem && <> {problem}, so it can’t be sent. Decline it and refund instead.</>}</>}
          actions={can('refunds.approve') && <><Button size="sm" variant="primary" icon={Check} disabled={!!problem} onClick={() => setAsk('yes')}>Approve</Button><Button size="sm" icon={X} onClick={() => setAsk('no')}>Decline</Button></>}
        />
      )}
      <ConfirmDialog
        open={ask === 'yes'} onClose={() => setAsk(null)} icon={Check} danger={false} title={`Approve ${name.toLowerCase()}?`} confirm="Approve" cancel="Go back"
        text={refund ? `The money goes back to the shopper’s ${refundTo(order)}. This can’t be undone.` : 'The store gets a free order to pack.'}
        onConfirm={() => { decideFix(order.id, f.id, true).then(() => toast({ title: refund ? `Refunded ${rupees(f.amount)}` : 'Replacement created', text: order.id }), fail('Couldn’t approve it')); }}
      />
      <ReasonDialog
        open={ask === 'no'} onClose={() => setAsk(null)} icon={X} title={`Decline ${name.toLowerCase()}?`} text={`${f.askedBy} sees your reason. The shopper is not told.`} label="Why are you declining?" confirm="Decline"
        reasons={['The amount is too high', 'We need a photo first', 'The items were fine']} onConfirm={(r) => { decideFix(order.id, f.id, false, r).then(() => toast({ title: 'Declined', text: order.id, tone: 'info' }), fail('Couldn’t decline it')); }}
      />
    </>
  );
}

/** What was given back on this order so far. */
export function FixRows({ order }: { order: Order }) {
  const { products } = useAdmin();
  const { can } = useSession();
  if (!order.fixes?.length) return null;
  return (
    <ul className="adm-fixes">
      {order.fixes.map((f) => {
        const { label, tone } = fixStateInfo(f);
        return (
          <li key={f.id} title={fixText(f)}>
            <span><strong>{f.kind === 'refund' ? `Refund ${rupees(f.amount)}` : <>Replacement{f.orderId && can('orders.view') && <> <Link to={`/orders/${f.orderId}`}>{f.orderId}</Link></>}</>}</strong><span>{fixNames(f, order, products)}</span></span>
            <Badge tone={tone}>{label}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

/** Buttons that open the refund or replacement question. Out of stock: the question offers a refund instead. */
export function useGiveBack(order: Order | undefined, ticket?: Ticket) {
  const { can } = useSession();
  const [kind, setKind] = useState<Fix['kind'] | null>(null);
  return {
    mayReplace: !!order && can('orders.refund') && canReplace(order),
    ask: setKind,
    dialog: order && kind && <GiveBackDialog order={order} ticket={ticket} kind={kind} onClose={() => setKind(null)} />,
  };
}

/** Opens the ticket from anywhere. */
export function TicketLink({ id }: { id: string }) {
  const go = useNavigate();
  return <Button size="sm" variant="ghost" onClick={() => go(`/support/${id}`)}>Open {id}</Button>;
}
