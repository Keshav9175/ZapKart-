import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { CircleCheck, Lock, MapPin, PackagePlus, Paperclip, Phone, RotateCcw, Store } from 'lucide-react';
import { Alert, Avatar, Button, Card, Chat, ChatDay, Checkbox, Composer, cx, DescriptionList, Message, PhotoPicker, plural, rupees, SegmentedControl, useToast } from '@/zapkart';
import { OrderStatusTag, PaymentTag } from '@admin/components/Order';
import { ApprovalAlert, FixRows } from '@admin/components/Refund';
import { Screen } from '@admin/components/Screen';
import { NotFound } from '@admin/components/States';
import { ProductCell } from '@admin/components/Stock';
import { ReplyTime, TicketRows, TicketStatusTag, useTicketActions } from '@admin/components/Ticket';
import { useUnsavedPage } from '@admin/components/Unsaved';
import { ago, DAY, dayOf, timeOf } from '@admin/data/clock';
import { isActive, lineInfo, orderTotal } from '@admin/data/rules';
import { isOpen, problemInfo } from '@admin/data/support';
import type { Order, Ticket } from '@admin/data/types';
import { useFailure } from '@admin/api/access';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';

const dayName = (at: number, now: number) => { const today = new Date(now).setHours(0, 0, 0, 0); return at >= today ? 'Today' : at >= today - DAY ? 'Yesterday' : dayOf(at); };

/** Messages with the shopper, private notes in between, oldest first. */
function Conversation({ ticket }: { ticket: Ticket }) {
  const { stores, customers } = useAdmin();
  const photo = customers.find((c) => c.id === ticket.customerId)?.photo;
  const now = useNow();
  const box = useRef<HTMLDivElement>(null);
  const store = stores.find((s) => s.id === ticket.storeId)?.name;
  // The newest message is always in view
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [ticket.messages.length]);
  return (
    <div className="adm-chat" ref={box} tabIndex={0}>
      <Chat>
        {ticket.messages.map((m, i) => {
          const day = dayName(m.at, now);
          return (
            <Fragment key={m.id}>
              {(i === 0 || dayName(ticket.messages[i - 1].at, now) !== day) && <ChatDay>{day}</ChatDay>}
              <Message from={m.from === 'shopper' ? 'in' : m.from === 'team' ? 'out' : 'note'} author={m.by} avatar={m.from === 'shopper' && photo ? <Avatar name={m.by} src={photo} size="sm" /> : undefined} photos={m.photos} noteLabel={m.toStore ? `Question for the ${store} store` : 'Private note'} meta={`${m.by}, ${timeOf(m.at)}`}>{m.text}</Message>
            </Fragment>
          );
        })}
      </Chat>
    </div>
  );
}

type Draft = { reply: string; note: string; photos: string[]; wait: boolean };
const blank: Draft = { reply: '', note: '', photos: [], wait: false };

/** Reply to the shopper, or write a note for the team. The two look different and keep their own text. */
function ReplyBox({ ticket, draft, setDraft }: { ticket: Ticket; draft: Draft; setDraft: (d: Draft) => void }) {
  const { addMessage } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const failed = useFailure();
  const mayReply = can('tickets.reply');
  const [mode, setMode] = useState<'reply' | 'note'>(mayReply ? 'reply' : 'note');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const note = mode === 'note';
  // The text stays in the box until the server has it, so nothing is lost if sending fails
  const send = (text: string) => {
    if (busy) return;
    setBusy(true);
    const done = note
      ? addMessage(ticket.id, { from: 'note', text }).then(() => {
        setDraft({ ...draft, note: '' });
        toast({ title: !mayReply && ticket.store === 'asked' ? 'Answer sent to the support team' : 'Note added' });
      })
      : addMessage(ticket.id, { from: 'team', text, photos: draft.photos.length ? draft.photos : undefined }, { waitForShopper: draft.wait }).then(() => {
        setDraft({ ...draft, reply: '', photos: [], wait: false });
        toast({ title: 'Reply sent', text: draft.wait ? 'Waiting for the shopper now.' : undefined });
      });
    done.catch((e: unknown) => { const t = failed(e); if (t) toast({ title: note ? 'Couldn’t add the note' : 'Couldn’t send the reply', text: t, tone: 'danger' }); }).finally(() => setBusy(false));
  };
  return (
    <div className={cx('adm-reply', note && 'is-note')}>
      {mayReply && <SegmentedControl aria-label="Write" value={mode} onChange={(v) => setMode(v as 'reply' | 'note')} options={[{ value: 'reply', label: 'Reply to shopper' }, { value: 'note', label: 'Private note', icon: Lock }]} />}
      <Composer
        value={note ? draft.note : draft.reply} onChange={(v) => setDraft({ ...draft, [mode]: v })} onSend={send} maxRows={6} ready={!note && draft.photos.length > 0}
        label={note ? 'Private note' : 'Reply to shopper'} placeholder={note ? (mayReply ? 'Only your team sees this' : 'Write to the support team. The shopper does not see it.') : 'Write to the shopper'} sendLabel={note ? 'Add note' : 'Send reply'}
        attachments={!note && draft.photos.length > 0 ? <PhotoPicker value={draft.photos} onChange={(photos) => setDraft({ ...draft, photos })} /> : undefined}
        tools={mayReply && (
          <span className={cx('adm-reply-tools', note && 'is-off')} inert={note}>
            <Button size="sm" variant="ghost" iconOnly icon={Paperclip} aria-label="Add photos" disabled={draft.photos.length > 0} onClick={() => file.current?.click()} />
            <Checkbox label="Wait for the shopper’s answer" checked={draft.wait} onChange={(e) => setDraft({ ...draft, wait: e.target.checked })} />
          </span>
        )}
      />
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { const photos = [...(e.target.files ?? [])].filter((f) => f.type.startsWith('image/')).slice(0, 4).map((f) => URL.createObjectURL(f)); if (photos.length) setDraft({ ...draft, photos }); e.target.value = ''; }} />
    </div>
  );
}

function OrderSummary({ order, ticket, onRefund, onReplace }: { order: Order; ticket: Ticket; onRefund?: () => void; onReplace?: () => void }) {
  const { products, settings } = useAdmin();
  const now = useNow();
  const { can } = useSession();
  return (
    <Card
      as="section" titleAs="h2" title={can('orders.view') ? <Link to={`/orders/${order.id}`} className="u-num">{order.id}</Link> : order.id} actions={<OrderStatusTag status={order.status} />}
      footer={(onRefund || onReplace) && <>{onReplace && <Button icon={PackagePlus} onClick={onReplace}>Send replacement</Button>}{onRefund && <Button icon={RotateCcw} onClick={onRefund}>Refund</Button>}</>}
    >
      <ul className="adm-pick adm-affected">
        {lineInfo(order, products).map((l) => {
          const hit = ticket.lines.find((x) => x.productId === l.productId && x.packId === l.packId);
          return <li key={l.productId + l.packId} className={hit && 'is-hit'}><ProductCell product={l.product} meta={hit ? `${problemInfo[ticket.problem].label}${l.quantity > 1 ? `, ${hit.quantity} of ${l.quantity}` : ''}` : l.pack.label} /><strong className="adm-qty">× {l.quantity}</strong><span className="u-num adm-line-total">{rupees(l.amount)}</span></li>;
        })}
      </ul>
      <dl className="adm-amounts">
        <div><dt>Placed</dt><dd>{ago(order.placedAt, now)}</dd></div>
        <div><dt>{order.payment.method}</dt><dd><PaymentTag order={order} /></dd></div>
        <div className="is-total"><dt>Total</dt><dd className="u-num">{rupees(orderTotal(order, products, settings).total)}</dd></div>
      </dl>
      <FixRows order={order} />
    </Card>
  );
}

export default function SupportTicket() {
  const { id } = useParams();
  return <TicketPage key={id} id={id ?? ''} />;
}

function TicketPage({ id }: { id: string }) {
  const { tickets, findOrder, customers, stores } = useAdmin();
  const now = useNow();
  const { inScope, can, role } = useSession();
  const { panels, ask, may } = useTicketActions();
  const [draft, setDraft] = useState(blank);
  const { dialog } = useUnsavedPage(draft.reply.trim() !== '' || draft.note.trim() !== '' || draft.photos.length > 0);
  const ticket = tickets.find((t) => t.id === id);
  const back = { to: '/support', label: 'Support' };
  // Another store's ticket looks exactly like one that does not exist
  if (!ticket || (ticket.storeId ? !inScope(ticket.storeId) : role.scope !== 'all')) return <Screen title="Ticket not found" needs="tickets.view" back={back}><NotFound what="ticket" back="/support" backLabel="See all tickets" /></Screen>;

  const order = ticket.orderId ? findOrder(ticket.orderId) : undefined;
  const customer = customers.find((c) => c.id === ticket.customerId);
  const store = stores.find((s) => s.id === ticket.storeId);
  const helper = ticket.assignedName;
  // Where this order goes, which can be another city than the shopper's usual address
  const goesTo = order?.address?.line ?? customer?.address;
  const past = tickets.filter((t) => t.customerId === ticket.customerId && t.id !== ticket.id && (t.storeId ? inScope(t.storeId) : role.scope === 'all'));
  const contact = can('customers.contact') || (!!order && isActive(order) && can('orders.view'));
  const m = may(ticket);
  const open = isOpen(ticket);
  const first = customer?.name.split(' ')[0];

  return (
    <Screen
      title={problemInfo[ticket.problem].label} badge={<><span className="adm-title-id u-num">{ticket.id}</span><TicketStatusTag status={ticket.status} /></>} needs="tickets.view" back={back}
      actions={<>
        {m.store && <Button icon={Store} onClick={() => ask('store', ticket)}>Ask the store</Button>}
        {m.reply && <Button icon={CircleCheck} variant="primary" disabled={!m.solve} title={m.solve ? undefined : 'An admin has to answer the request first'} onClick={() => ask('solve', ticket)}>Mark as solved</Button>}
        {m.reopen && <Button icon={RotateCcw} onClick={() => ask('reopen', ticket)}>Open again</Button>}
      </>}
    >
      {dialog}
      {panels}
      <div className="adm-ticket">
        <div className="adm-ticket-main">
          {order && <ApprovalAlert order={order} />}
          {can('tickets.note') && !can('tickets.reply') && ticket.store === 'asked' && open && <Alert tone="info" title="The support team asked you something" text="Answer with a private note below." />}
          <section className="mn-card adm-talk" aria-label="Conversation">
            <Conversation ticket={ticket} />
            {open && can('tickets.note') && <ReplyBox ticket={ticket} draft={draft} setDraft={setDraft} />}
            {!open && <p className="adm-talk-end">This ticket is solved. It opens again if {first} replies.</p>}
          </section>
        </div>
        <div className="adm-ticket-side">
          <Card as="section" title="Details" titleAs="h2">
            <DescriptionList items={[
              { term: 'Time to reply', detail: <ReplyTime ticket={ticket} /> },
              ...(ticket.wants ? [{ term: 'Shopper wants', detail: ticket.wants === 'refund' ? 'A refund' : 'A replacement' }] : []),
              { term: 'Assigned to', detail: <span className="adm-assigned">{helper ?? 'Nobody'}{m.assign && <Button size="sm" variant="link" onClick={() => ask('assign', ticket)}>{helper ? 'Change' : 'Assign'}</Button>}</span> },
              { term: order ? 'Order from' : 'Store', detail: store?.name ?? 'None' },
              { term: 'Came in', detail: `${ago(ticket.createdAt, now)}${ticket.byPhone ? ', by phone' : ''}` },
            ]} />
          </Card>
          {order && <OrderSummary order={order} ticket={ticket} onRefund={m.refund ? () => ask('refund', ticket) : undefined} onReplace={m.replace ? () => ask('replacement', ticket) : undefined} />}
          <Card as="section" title="Shopper" titleAs="h2" actions={can('customers.view') && <Link to={`/shoppers?open=${ticket.customerId}`}>See shopper</Link>}>
            <div className="adm-person"><Avatar name={customer?.name ?? ''} src={customer?.photo} size="md" /><div><strong>{customer?.name}</strong>{customer?.totals && <span>{plural(customer.totals.orders, 'order')} so far</span>}</div></div>
            {contact ? <ul className="adm-facts"><li><Phone aria-hidden />{customer?.phone}</li>{goesTo && <li><MapPin aria-hidden />{goesTo}</li>}</ul> : <ul className="adm-facts"><li><Lock aria-hidden />Phone and address are hidden for your role.</li></ul>}
          </Card>
          {past.length > 0 && <Card as="section" title="Other tickets" titleAs="h2" flush><TicketRows tickets={past} showShopper={false} /></Card>}
          <Card as="section" title="History" titleAs="h2"><ol className="adm-history">{[...ticket.events].reverse().map((e, i) => <li key={i}><strong>{e.label}</strong><span>{e.by}, {ago(e.at, now).replace(/^(Just|Yesterday)/, (w) => w.toLowerCase())}</span></li>)}</ol></Card>
        </div>
      </div>
    </Screen>
  );
}
