import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bell, Warehouse, Clock3, Headset, MessageCircleQuestion, ShieldCheck, PackageX, RotateCcw, Sparkle, Store, UserPlus } from 'lucide-react';
import { Button, Notification, NotificationList, Popover, plural, rupees, type IconType, type NotificationProps } from '@/zapkart';
import type { Permission } from '@admin/access/permissions';
import { ago, minutesSince } from '@admin/data/clock';
import { isLate, isRunning, stockLevel } from '@admin/data/rules';
import { useAdmin, useNow } from '@admin/state/AdminData';
import { useSession } from '@admin/state/Session';
import { useMyTickets } from '@admin/state/tickets';
import { isOpen, isReplyLate, openTicketOf, problemInfo, replyDue, waitingFix } from '@admin/data/support';
import { State } from './States';

export interface AlertItem {
  id: string;
  icon: IconType;
  tone: NotificationProps['tone'];
  text: string;
  meta?: string;
  /** When it started. Left out when we don't know, so no made-up time is shown. */
  at?: number;
  to: string;
  needs: Permission;
}

/** Things that need this person, worst first. Used by the bell and by the home pages. */
export function useAlerts(): AlertItem[] {
  const { orders, inventory, products, staff, settings, customers, stores } = useAdmin();
  const tickets = useMyTickets();
  const now = useNow();
  const { shownStores, can } = useSession();
  return useMemo(() => {
    const list: AlertItem[] = [];
    for (const store of shownStores) {
      const mine = orders.filter((o) => o.storeId === store.id);
      const many = shownStores.length > 1;
      const at = many ? ` at ${store.name}` : '';
      mine.filter((o) => isLate(o, now, settings)).forEach((o) => list.push({ id: `late-${o.id}`, icon: Clock3, tone: 'danger', text: `${o.id} is late${at}`, meta: `Waiting ${minutesSince(o.placedAt, now)} min, target ${settings.deliverWithin} min`, at: o.placedAt, to: `/orders/${o.id}`, needs: 'orders.view' }));
      const waiting = mine.filter((o) => o.status === 'placed' && minutesSince(o.placedAt, now) >= 2);
      if (waiting.length) list.push({ id: `new-${store.id}-${waiting.length}`, icon: Sparkle, tone: 'warning', text: `${plural(waiting.length, 'new order')} not accepted${at}`, meta: 'Waiting more than 2 min', at: waiting[0].placedAt, to: '/orders', needs: 'orders.view' });
      mine.forEach((o) => {
        const fix = waitingFix(o);
        if (fix) list.push({ id: `approve-${fix.id}`, icon: ShieldCheck, tone: 'warning', text: `${fix.kind === 'refund' ? 'Refund' : 'Replacement'} of ${rupees(fix.amount)} needs approval`, meta: `${o.id}, asked by ${fix.askedBy}`, at: fix.askedAt, to: fix.ticketId ? `/support/${fix.ticketId}` : `/orders/${o.id}`, needs: 'refunds.approve' });
      });
      // A request with an open ticket is answered there
      mine.filter((o) => o.payment.state === 'refund-requested' && !waitingFix(o) && !openTicketOf(tickets, o.id)).forEach((o) => list.push({ id: `refund-${o.id}`, icon: RotateCcw, tone: 'warning', text: `Refund asked for ${o.id}`, meta: customers.find((c) => c.id === o.customerId)?.name, at: o.events.at(-1)?.at ?? o.placedAt, to: `/orders/${o.id}`, needs: 'orders.refund' }));
      if (store.status === 'paused') list.push({ id: `paused-${store.id}`, icon: Store, tone: 'warning', text: `${store.name} is inactive`, meta: store.pauseReason, to: `/stores/${store.id}`, needs: 'stores.view' });
      if (!isRunning(store)) continue;
      // Only products on sale count: drafts and archived ones are not sold
      const gone = Object.entries(inventory[store.id] ?? {}).filter(([, r]) => stockLevel(r) === 'out').map(([sku]) => products.find((p) => p.id === sku.split('/')[0])).filter((p) => p?.status === 'live').map((p) => p!.name);
      if (gone.length) list.push({ id: `out-${store.id}-${gone.length}`, icon: gone.length > 3 ? PackageX : Warehouse, tone: 'danger', text: `${plural(gone.length, 'item')} out of stock${at}`, meta: [...new Set(gone)].slice(0, 3).join(', '), to: '/inventory?level=out', needs: 'inventory.view' });
    }
    const named = (id: string) => customers.find((c) => c.id === id)?.name;
    tickets.filter(isOpen).forEach((t) => {
      const store = stores.find((s) => s.id === t.storeId)?.name;
      const asked = [...t.messages].reverse().find((m) => m.toStore);
      if (isReplyLate(t, now, settings)) list.push({ id: `late-${t.id}`, icon: Headset, tone: 'danger', text: `${t.id} is late for a reply`, meta: `${named(t.customerId)}, ${problemInfo[t.problem].label.toLowerCase()}`, at: replyDue(t, settings) ?? now, to: `/support/${t.id}`, needs: 'tickets.reply' });
      if (t.store === 'asked' && !can('tickets.reply')) list.push({ id: `asked-${t.id}-${asked?.at}`, icon: MessageCircleQuestion, tone: 'warning', text: `Support asked you about ${t.orderId ?? t.id}`, meta: asked?.text, at: asked?.at ?? now, to: `/support/${t.id}`, needs: 'tickets.note' });
      if (t.store === 'answered') list.push({ id: `answered-${t.id}-${t.messages.length}`, icon: MessageCircleQuestion, tone: 'neutral', text: `${store} answered about ${t.id}`, meta: t.messages.filter((m) => m.from === 'note').at(-1)?.text, at: t.messages.at(-1)?.at ?? now, to: `/support/${t.id}`, needs: 'tickets.reply' });
    });
    const fresh = tickets.filter((t) => t.status === 'new' && !isReplyLate(t, now, settings));
    if (fresh.length) list.push({ id: `tickets-${fresh.length}`, icon: Headset, tone: 'warning', text: plural(fresh.length, 'new ticket'), meta: 'Nobody is working on these yet', at: Math.min(...fresh.map((t) => t.createdAt)), to: '/support', needs: 'tickets.reply' });
    const invited = staff.filter((s) => s.status === 'invited' && s.storeIds.some((id) => shownStores.some((x) => x.id === id)));
    if (invited.length) list.push({ id: `invited-${invited.length}`, icon: UserPlus, tone: 'neutral', text: `${plural(invited.length, 'invite')} not accepted yet`, meta: invited.map((s) => s.name).join(', '), to: '/staff', needs: 'staff.manage' });
    const rank = { danger: 0, warning: 1, neutral: 2, primary: 2, success: 3, ai: 3 };
    return list.filter((a) => can(a.needs)).sort((a, b) => rank[a.tone ?? 'neutral'] - rank[b.tone ?? 'neutral'] || Number(b.id.startsWith('late')) - Number(a.id.startsWith('late')) || (a.at ?? Infinity) - (b.at ?? Infinity) || 0);
  }, [orders, inventory, products, staff, now, settings, customers, shownStores, can, tickets, stores]);
}

/** The bell in the top bar. */
export function AlertsBell() {
  const alerts = useAlerts();
  const now = useNow();
  const go = useNavigate();
  const [read, setRead] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const unread = alerts.filter((a) => !read.includes(a.id)).length;
  return (
    <Popover
      align="end" open={open} onOpenChange={setOpen} panelClassName="adm-alerts"
      trigger={<Button variant="ghost" iconOnly icon={Bell} aria-label={unread ? `Alerts, ${unread} new` : 'Alerts'} className="adm-bell">{unread > 0 && <i className="adm-bell-dot" aria-hidden />}</Button>}
    >
      <NotificationList title="Alerts" unreadCount={unread} onMarkAllRead={() => setRead(alerts.map((a) => a.id))}>
        {alerts.length === 0 && <State art="all-done" title="Nothing needs you" text="New problems show up here." />}
        {alerts.map((a) => (
          <Notification key={a.id} icon={a.icon} tone={a.tone} time={a.at !== undefined && ago(a.at, now)} unread={!read.includes(a.id)} onClick={() => { setRead([...read, a.id]); setOpen(false); go(a.to); }}>
            <strong>{a.text}</strong>{a.meta && <span className="adm-alert-meta">{a.meta}</span>}
          </Notification>
        ))}
      </NotificationList>
    </Popover>
  );
}
