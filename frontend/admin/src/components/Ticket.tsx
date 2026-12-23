import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { CircleCheck, Clock3, ExternalLink, MessageCircleQuestion, PackagePlus, RotateCcw, Store, UserRound } from 'lucide-react';
import { Button, Card, cx, Field, IconBox, List, ListItem, MenuItem, Modal, Select, Status, Textarea, useToast } from '@/zapkart';
import { ago, duration, MINUTE } from '@admin/data/clock';
import { canGiveBack, canReplace, isOpen, openTicketOf, problemInfo, replyDue, ticketStatusInfo, waitingFix } from '@admin/data/support';
import type { Fix, ProblemType, Ticket, TicketStatus } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { useHelpers } from '@admin/state/tickets';
import { useFailure } from '@admin/api/access';
import { ConfirmDialog } from './Dialogs';
import { GiveBackDialog } from './Refund';
import { RowMenu } from './RowMenu';
import { State } from './States';
import { useUnsavedPanel } from './Unsaved';

export function TicketStatusTag({ status }: { status: TicketStatus }) {
  return <Status tone={ticketStatusInfo[status].tone}>{ticketStatusInfo[status].label}</Status>;
}

export function ProblemTag({ problem }: { problem: ProblemType }) {
  const { icon: Icon, label } = problemInfo[problem];
  return <span className="adm-problem"><Icon aria-hidden />{label}</span>;
}

/** Time left to reply. Red when we are late. */
export function ReplyTime({ ticket }: { ticket: Ticket }) {
  const { settings } = useAdmin();
  const now = useNow();
  const due = replyDue(ticket, settings);
  if (ticket.status === 'solved') return <span className="u-muted u-num">{ticket.solvedAt ? ago(ticket.solvedAt, now) : ''}</span>;
  if (due === undefined) return <span className="u-muted">Replied</span>;
  const late = now >= due;
  const mins = late ? Math.max(1, Math.floor((now - due) / MINUTE)) : Math.ceil((due - now) / MINUTE);
  return <span className={cx('adm-age', late && 'is-late', !late && mins <= 2 && 'is-slow')}><Clock3 aria-hidden />{late ? `${duration(mins)} late` : `${duration(mins)} left`}</span>;
}

/* ----------------------------------------------------------------- Actions */

function AssignDialog({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const { assignTicket } = useAdmin();
  const { user } = useSession();
  const { toast } = useToast();
  const failed = useFailure();
  const helpers = useHelpers(ticket.storeId);
  const [to, setTo] = useState(ticket.assignedTo ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = () => {
    const person = helpers.find((h) => h.id === to);
    if (to === (ticket.assignedTo ?? '')) { onClose(); return; }
    setBusy(true);
    assignTicket(ticket.id, person)
      .then(() => { toast({ title: person ? `Assigned to ${person.id === user.id ? 'you' : person.name}` : 'Nobody is assigned', text: ticket.id }); onClose(); })
      .catch((e: unknown) => { setError(failed(e)); setBusy(false); });
  };
  return (
    <Modal open onClose={onClose} size="sm" title={`Assign ${ticket.id}`} icon={<IconBox size="lg" tone="primary" icon={UserRound} />} footer={<><Button onClick={onClose}>Go back</Button><Button variant="primary" loading={busy} onClick={save}>Assign</Button></>}>
      <Field label="Assigned to" error={error || undefined}><Select value={to} onChange={(v) => { setTo(v); setError(''); }} options={[{ value: '', label: 'Nobody' }, ...helpers.map((h) => ({ value: h.id, label: h.id === user.id ? `${h.name} (you)` : h.name }))]} /></Field>
    </Modal>
  );
}

function AskStoreDialog({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const { addMessage, stores } = useAdmin();
  const { toast } = useToast();
  const failed = useFailure();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { close, dialog } = useUnsavedPanel(text.trim() !== '', onClose);
  const store = stores.find((s) => s.id === ticket.storeId)?.name;
  const send = () => {
    if (!text.trim()) { setError('Write your question.'); return; }
    setBusy(true);
    addMessage(ticket.id, { from: 'note', text: text.trim(), toStore: true })
      .then(() => { toast({ title: `Asked ${store}`, text: 'The answer comes as a private note.' }); onClose(); })
      .catch((e: unknown) => { setError(failed(e)); setBusy(false); });
  };
  return (
    <>
      <Modal open onClose={close} size="sm" title={`Ask the ${store} store`} icon={<IconBox size="lg" tone="primary" icon={Store} />} footer={<><Button onClick={close}>Go back</Button><Button variant="primary" loading={busy} onClick={send}>Ask the store</Button></>}>
        <Field label="Your question" hint={ticket.orderId ? `Goes to ${store}, the store that packs order ${ticket.orderId}. The shopper does not see this.` : 'The shopper does not see this.'} required error={error || undefined}><Textarea rows={3} maxLength={300} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} /></Field>
      </Modal>
      {dialog}
    </>
  );
}

type Job = 'assign' | 'store' | 'refund' | 'replacement' | 'solve' | 'reopen';

/** Everything a person can do to a ticket: the "…" menu, and the questions behind it. */
export function useTicketActions() {
  const { findOrder, solveTicket, reopenTicket, stores } = useAdmin();
  const { can } = useSession();
  const { toast } = useToast();
  const failed = useFailure();
  const fail = (title: string) => (e: unknown) => { const text = failed(e); if (text) toast({ title, text, tone: 'danger' }); };
  const go = useNavigate();
  const [job, setJob] = useState<{ kind: Job; id: string } | null>(null);
  const { tickets } = useAdmin();
  const close = () => setJob(null);
  const ask = (kind: Job, t: Ticket) => setJob({ kind, id: t.id });
  const ticket = tickets.find((t) => t.id === job?.id);
  const orderOf = (t?: Ticket) => (t?.orderId ? findOrder(t.orderId) : undefined);
  const order = orderOf(ticket);

  /** What this person may do to this ticket right now. */
  const may = (t: Ticket) => {
    const o = orderOf(t);
    const open = isOpen(t);
    const reply = can('tickets.reply');
    return {
      reply: reply && open, assign: can('tickets.assign') && open, store: reply && open && stores.some((s) => s.id === t.storeId),
      refund: can('orders.refund') && open && !!o && canGiveBack(o), replace: can('orders.refund') && open && !!o && canReplace(o),
      // A refund that waits for an admin has to be answered first
      solve: reply && open && !(o && waitingFix(o)?.ticketId === t.id), reopen: reply && !open,
    };
  };

  const menu = (t: Ticket) => {
    const m = may(t);
    return (
      <RowMenu label={`Actions for ${t.id}`}>
        <MenuItem icon={ExternalLink} onClick={() => go(`/support/${t.id}`)}>Open ticket</MenuItem>
        {m.assign && <MenuItem icon={UserRound} onClick={() => ask('assign', t)}>Assign</MenuItem>}
        {m.store && <MenuItem icon={Store} onClick={() => ask('store', t)}>Ask the store</MenuItem>}
        {m.refund && <MenuItem icon={RotateCcw} onClick={() => ask('refund', t)}>Refund</MenuItem>}
        {m.replace && <MenuItem icon={PackagePlus} onClick={() => ask('replacement', t)}>Send replacement</MenuItem>}
        {m.solve && <MenuItem icon={CircleCheck} onClick={() => ask('solve', t)}>Mark as solved</MenuItem>}
        {m.reopen && <MenuItem icon={RotateCcw} onClick={() => ask('reopen', t)}>Open again</MenuItem>}
      </RowMenu>
    );
  };

  const waiting = ticket && ticket.waitingSince !== undefined;
  const panels = (
    <>
      {ticket && job?.kind === 'assign' && <AssignDialog ticket={ticket} onClose={close} />}
      {ticket && job?.kind === 'store' && <AskStoreDialog ticket={ticket} onClose={close} />}
      {ticket && order && (job?.kind === 'refund' || job?.kind === 'replacement') && <GiveBackDialog order={order} ticket={ticket} kind={job.kind as Fix['kind']} onClose={close} />}
      <ConfirmDialog
        open={job?.kind === 'solve'} onClose={close} icon={CircleCheck} danger={false} title={`Mark ${ticket?.id} as solved?`} confirm="Mark as solved" cancel="Go back"
        text={waiting ? 'You have not replied to the last message yet. The shopper sees that the ticket is closed.' : 'The shopper sees that the ticket is closed. If they reply, it opens again.'}
        onConfirm={() => { if (ticket) solveTicket(ticket.id).then(() => toast({ title: 'Ticket solved', text: ticket.id }), fail('Couldn’t solve the ticket')); }}
      />
      <ConfirmDialog
        open={job?.kind === 'reopen'} onClose={close} icon={RotateCcw} danger={false} title={`Open ${ticket?.id} again?`} confirm="Open again" cancel="Go back" text="It goes back to In progress, and the shopper sees that you are working on it."
        onConfirm={() => { if (ticket) reopenTicket(ticket.id).then(() => toast({ title: 'Ticket is open again', text: ticket.id }), fail('Couldn’t open the ticket again')); }}
      />
    </>
  );
  return { menu, panels, ask, may };
}

/* ------------------------------------------------------------------- Lists */

/** Tickets as short rows that open the ticket. */
export function TicketRows({ tickets, empty, limit = 6, showShopper = true }: { tickets: Ticket[]; empty?: ReactNode; limit?: number; showShopper?: boolean }) {
  const { customers } = useAdmin();
  const go = useNavigate();
  if (tickets.length === 0) return empty;
  return (
    <List className="adm-links" value="" onChange={(id) => go(`/support/${id}`)}>
      {tickets.slice(0, limit).map((t) => (
        <ListItem key={t.id} value={t.id} title={showShopper ? customers.find((c) => c.id === t.customerId)?.name : problemInfo[t.problem].label} sub={showShopper ? `${problemInfo[t.problem].label} · ${t.id}` : t.id}
          meta={isOpen(t) && showShopper ? <ReplyTime ticket={t} /> : <TicketStatusTag status={t.status} />} />
      ))}
    </List>
  );
}

/** Tickets in a card, for home pages. */
export function TicketCard({ title, tickets, empty }: { title: string; tickets: Ticket[]; empty: { title: string; text: string } }) {
  const go = useNavigate();
  return (
    <Card as="section" title={title} titleAs="h2" flush actions={<Button variant="ghost" size="sm" onClick={() => go('/support')}>See all tickets</Button>}>
      <TicketRows tickets={tickets} empty={<State art="all-done" {...empty} />} />
    </Card>
  );
}

export { MessageCircleQuestion as ticketIcon, openTicketOf };
