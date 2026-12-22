import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, ButtonLink, ChoiceCard, DescriptionList, Field, FormWizard, PhotoPicker, RadioGroup, rupees, Select, Textarea, useToast } from '@/zapkart';
import { LinePicker } from '@admin/components/LinePicker';
import { Screen } from '@admin/components/Screen';
import { differs, useUnsavedPage } from '@admin/components/Unsaved';
import { ago } from '@admin/data/clock';
import { lineInfo, orderTotal, statusInfo } from '@admin/data/rules';
import { isOpen, problemInfo, problemTypes } from '@admin/data/support';
import type { OrderLine, ProblemType } from '@admin/data/types';
import { useFailure } from '@admin/api/access';
import { useAdmin, useNow } from '@admin/state/AdminData';

const NONE = 'none';
const start = { customerId: '', orderId: '', problem: '' as ProblemType | '', lines: [] as OrderLine[], text: '', photos: [] as string[], wants: 'refund' };

/** For problems that come in by phone. */
export default function SupportNew() {
  const { customers, orders, products, settings, tickets, stores, addTicket } = useAdmin();
  const now = useNow();
  const { toast } = useToast();
  const failed = useFailure();
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  const [d, setD] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { dialog, leave } = useUnsavedPage(differs(d, start));
  const set = (p: Partial<typeof d>) => { setD({ ...d, ...p }); setErrors({}); };
  const check = (e: Record<string, string | false>) => { const bad = Object.fromEntries(Object.entries(e).filter(([, v]) => v)) as Record<string, string>; setErrors(bad); return Object.keys(bad).length ? 'Check the fields marked in red.' : null; };

  const customer = customers.find((c) => c.id === d.customerId);
  // The shopper list if this person may see it, else everyone they know from orders and tickets
  const listed = customers.filter((c) => c.totals), people = listed.length ? listed : customers;
  const theirs = orders.filter((o) => o.customerId === d.customerId && !o.replaces).sort((a, b) => b.placedAt - a.placedAt).slice(0, 5);
  const order = orders.find((o) => o.id === d.orderId);
  const asksItems = !!order && !!d.problem && !!problemInfo[d.problem].items;
  const open = d.problem ? tickets.find((t) => isOpen(t) && t.customerId === d.customerId && t.problem === d.problem && (t.orderId ?? NONE) === d.orderId) : undefined;
  const store = stores.find((s) => s.id === order?.storeId);

  const finish = () => {
    if (!d.problem || busy) return;
    setBusy(true);
    addTicket({ customerId: d.customerId, orderId: order?.id, problem: d.problem, lines: asksItems ? d.lines : [], wants: asksItems ? (d.wants as 'refund' | 'replacement') : undefined, text: d.text.trim(), photos: d.photos })
      .then((id) => {
        leave();
        toast({ title: `${id} is ready`, text: 'It is assigned to you.' });
        go(`/support/${id}`, { replace: true });
      })
      .catch((e: unknown) => { const t = failed(e); if (t) toast({ title: 'Couldn’t make the ticket', text: t, tone: 'danger' }); setBusy(false); });
  };

  return (
    <Screen title="New ticket" needs="tickets.reply" back={{ to: '/support', label: 'Support' }} width="narrow">
      {dialog}
      <div className="mn-card adm-wizard">
        <FormWizard finishLabel="Make ticket" onFinish={finish} busy={busy} steps={[
          {
            title: 'Shopper', validate: () => check({ customer: !customer && 'Choose a shopper.', order: !!customer && !d.orderId && 'Choose an order, or “Not about an order”.' }), content: (
              <div className="adm-stack">
                <Field label="Shopper" required error={errors.customer}><Select searchable value={d.customerId} placeholder="Search by name or phone" onChange={(customerId) => set({ customerId, orderId: '', lines: [] })} options={people.map((c) => ({ value: c.id, label: c.phone ? `${c.name}, ${c.phone}` : c.name }))} /></Field>
                {customer && <Field label="Which order?" group required error={errors.order}>
                  <div className="adm-choices">
                    {theirs.map((o) => <ChoiceCard key={o.id} name="order" value={o.id} checked={d.orderId === o.id} onChange={() => set({ orderId: o.id, lines: [] })} title={o.id} description={`${ago(o.placedAt, now)} · ${rupees(orderTotal(o, products, settings).total)} · ${statusInfo[o.status].label}`} />)}
                    <ChoiceCard name="order" value={NONE} checked={d.orderId === NONE} onChange={() => set({ orderId: NONE, lines: [] })} title="Not about an order" description="Account, app or a general question" />
                  </div>
                </Field>}
              </div>
            ),
          },
          {
            title: 'Problem', validate: () => (open ? `${open.id} is already open for this problem.` : check({ problem: !d.problem && 'Choose a problem.', lines: asksItems && d.lines.length === 0 && 'Choose at least one item.' })), content: (
              <div className="adm-stack">
                <Field label="What is the problem?" group required error={errors.problem}>
                  <div className="adm-choices adm-choices--two">
                    {problemTypes.filter((p) => order || !(problemInfo[p].items || p === 'late')).map((p) => <ChoiceCard key={p} name="problem" value={p} checked={d.problem === p} onChange={() => set({ problem: p })} icon={problemInfo[p].icon} title={problemInfo[p].label} />)}
                  </div>
                </Field>
                {open && <Alert tone="warning" title={`${open.id} is already open for this problem`} text="Add what the shopper said there, so everything stays in one place." actions={<ButtonLink as={Link} size="sm" to={`/support/${open.id}`}>Open {open.id}</ButtonLink>} />}
                {asksItems && order && !open && <Field label="Which items?" group required error={errors.lines}><LinePicker order={order} value={d.lines} onChange={(lines) => set({ lines })} /></Field>}
              </div>
            ),
          },
          {
            title: 'Details', validate: () => check({ text: !d.text.trim() && 'Write what the shopper said.' }), content: (
              <div className="adm-stack">
                <Field label="What did the shopper say?" required error={errors.text}><Textarea rows={4} maxLength={500} value={d.text} onChange={(e) => set({ text: e.target.value })} /></Field>
                <Field label="Photos (optional)" group><PhotoPicker value={d.photos} onChange={(photos) => set({ photos })} /></Field>
                {asksItems && <Field label="What do they want?" group><RadioGroup direction="horizontal" value={d.wants} onChange={(wants) => set({ wants })} options={[{ value: 'refund', label: 'Refund' }, { value: 'replacement', label: 'Replacement' }]} /></Field>}
              </div>
            ),
          },
          {
            title: 'Review', content: (
              <DescriptionList items={[
                { term: 'Shopper', detail: customer?.name }, { term: 'Order', detail: order ? `${order.id}, ${store?.name}` : 'None' }, { term: 'Problem', detail: d.problem && problemInfo[d.problem].label },
                ...(asksItems && order ? [{ term: 'Items', detail: lineInfo({ ...order, lines: d.lines }, products).map((l) => `${l.product.name} × ${l.quantity}`).join(', ') }, { term: 'They want', detail: d.wants === 'refund' ? 'A refund' : 'A replacement' }] : []),
                { term: 'Shopper said', detail: d.text }, ...(d.photos.length ? [{ term: 'Photos', detail: <span className="mn-photos">{d.photos.map((p) => <img key={p} src={p} alt="" />)}</span> }] : []), { term: 'Assigned to', detail: 'You' },
              ]} />
            ),
          },
        ]} />
      </div>
    </Screen>
  );
}
