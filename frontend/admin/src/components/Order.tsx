import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Ban, Check, Clock3, RotateCcw } from 'lucide-react';
import { Badge, Button, cx, KanbanCard, rupees, Status, useToast, plural, type ButtonProps } from '@/zapkart';
import { dayOf, duration, minutesSince, timeOf } from '@admin/data/clock';
import { canCancel, deliveryMinutes, flow, isActive, isLate, isSlow, itemCount, lineInfo, nextStatus, orderTotal, paymentInfo, statusInfo } from '@admin/data/rules';
import { canGiveBack, openTicketOf } from '@admin/data/support';
import type { Order, OrderStatus } from '@admin/data/types';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { ReasonDialog } from './Dialogs';
import { GiveBackDialog } from './Refund';

export function OrderStatusTag({ status }: { status: OrderStatus }) {
  return <Status tone={statusInfo[status].tone}>{statusInfo[status].label}</Status>;
}

/** Marks a free order that makes up for a problem. */
export const ReplacementTag = () => <Badge tone="primary">Replacement</Badge>;

export function PaymentTag({ order }: { order: Order }) {
  const { label, tone } = paymentInfo[order.payment.state];
  return <Badge tone={tone}>{label}</Badge>;
}

/** How long the order has waited. Turns amber when the store is slow and red when the customer is waiting too long. */
export function OrderAge({ order }: { order: Order }) {
  const { settings } = useAdmin();
  const now = useNow();
  if (!isActive(order)) {
    const mins = deliveryMinutes(order);
    return <span className="u-muted u-num">{order.placedAt < new Date(now).setHours(0, 0, 0, 0) ? dayOf(order.placedAt) : mins ? `In ${mins} min` : timeOf(order.placedAt)}</span>;
  }
  const late = isLate(order, now, settings);
  const slow = !late && isSlow(order, now, settings);
  return (
    <span className={cx('adm-age', late && 'is-late', slow && 'is-slow')}>
      <Clock3 aria-hidden />{duration(minutesSince(order.placedAt, now))}
      {late && <span>late</span>}
    </span>
  );
}

/** The five steps of an order, with the time each one happened. */
export function OrderSteps({ order }: { order: Order }) {
  const at = flow.indexOf(order.status);
  if (order.status === 'cancelled') return null;
  return (
    <ol className="adm-steps">
      {flow.map((s, i) => {
        const Icon = statusInfo[s].icon;
        const event = order.events.find((e) => e.label === statusInfo[s].event);
        const done = i < at || order.status === 'delivered';
        return (
          <li key={s} className={cx(done && 'is-done', i === at && !done && 'is-now')} aria-current={i === at ? 'step' : undefined}>
            <span className="adm-step-icon">{done ? <Check aria-hidden /> : <Icon aria-hidden />}</span>
            <span className="adm-step-text"><strong>{statusInfo[s].label}</strong><span>{event ? timeOf(event.at) : i === at + 1 ? 'Next' : ''}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

/* ----------------------------------------------------------------- Actions */

/** Moves an order to its next step. Every move can be undone from the message. */
export function AdvanceButton({ order, children, ...rest }: { order: Order } & Omit<ButtonProps, 'onClick'>) {
  const { advanceOrder, restoreOrder } = useAdmin();
  const { user, can } = useSession();
  const { toast } = useToast();
  const info = statusInfo[order.status];
  if (!can('orders.pack') || !nextStatus(order.status)) return null;
  return (
    <Button
      {...rest}
      onClick={(e) => {
        e.stopPropagation();
        advanceOrder(order.id, user.name);
        toast({ title: info.done, text: order.id, action: 'Undo', onAction: () => restoreOrder(order) });
      }}
    >
      {children ?? info.action}
    </Button>
  );
}

const reasons = ['Item out of stock', 'Shopper changed their mind', 'Wrong address', 'Store is too busy'];

/** Cancel and refund, with their questions. Shows only what this role and this order allow. */
export function OrderProblemButtons({ order }: { order: Order }) {
  const { cancelOrder, products, settings, tickets } = useAdmin();
  const { user, can } = useSession();
  const { toast } = useToast();
  const [ask, setAsk] = useState<'cancel' | 'refund' | null>(null);
  const amount = rupees(orderTotal(order, products, settings).total);
  return (
    <>
      {can('orders.refund') && canGiveBack(order) && <Button icon={RotateCcw} variant={order.payment.state === 'refund-requested' ? 'primary' : 'secondary'} onClick={() => setAsk('refund')}>Refund</Button>}
      {can('orders.cancel') && canCancel(order) && <Button variant="danger-ghost" icon={Ban} onClick={() => setAsk('cancel')}>Cancel order</Button>}
      <ReasonDialog
        open={ask === 'cancel'} onClose={() => setAsk(null)} icon={Ban} title={`Cancel ${order.id}?`} label="Why are you cancelling?" reasons={reasons} confirm="Cancel order"
        text={order.replaces ? 'The items go back to the shelf and the shopper is told. The support team has to find another way to help.' : order.payment.state === 'paid' ? `The items go back to the shelf and the shopper is told. ${amount} will wait for a refund.` : 'The items go back to the shelf and the shopper is told.'}
        onConfirm={(r) => { cancelOrder(order.id, r, user.name); toast({ title: 'Order cancelled', text: order.id, tone: 'info' }); }}
      />
      {ask === 'refund' && <GiveBackDialog order={order} ticket={openTicketOf(tickets, order.id)} kind="refund" onClose={() => setAsk(null)} />}
    </>
  );
}

/* -------------------------------------------------------------- Board card */

export function OrderCard({ order, showStore }: { order: Order; showStore?: boolean }) {
  const { customers, products, settings, stores } = useAdmin();
  const go = useNavigate();
  const customer = customers.find((c) => c.id === order.customerId);
  const names = lineInfo(order, products).map((l) => l.product.name);
  const open = () => go(`/orders/${order.id}`);
  return (
    <KanbanCard
      className="adm-order-card" tabIndex={0} role="link" aria-label={`Open order ${order.id}`} onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); }}
      title={<span className="u-row u-between"><span className="u-row"><span className="u-num">{order.id}</span>{order.replaces && <ReplacementTag />}</span><OrderAge order={order} /></span>}
      sub={customer?.name}
      footer={<><span className="u-num">{order.replaces ? 'Free' : rupees(orderTotal(order, products, settings).total)}</span><AdvanceButton order={order} size="sm" variant={order.status === 'placed' ? 'primary' : 'secondary'} /></>}
    >
      <span className="adm-order-items u-clamp-2">{plural(itemCount(order), 'item')}: {names.join(', ')}</span>
      {showStore && <span className="mn-caption">{stores.find((s) => s.id === order.storeId)?.name}</span>}
    </KanbanCard>
  );
}

/** Label and value rows used in bills and summaries. */
export function Amounts({ rows, total }: { rows: [label: ReactNode, value: ReactNode][]; total: [label: string, value: ReactNode] }) {
  return (
    <dl className="adm-amounts">
      {rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd className="u-num">{v}</dd></div>)}
      <div className="is-total"><dt>{total[0]}</dt><dd className="u-num">{total[1]}</dd></div>
    </dl>
  );
}
