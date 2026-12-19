/** Sample tickets. They cover every status, problem and role, and point at real sample orders. */
import { initialCustomers } from './people';
import { DAY, HOUR, MINUTE, seeded, START } from './clock';
import { eventsFor } from './past';
import { initialProducts, initialSettings, past, seedOrders } from './seed';
import { couponFor, initialOffers } from './offers';
import { fixText, refundAmount, settle, valueOf } from './support';
import type { Fix, Order, OrderLine, ProblemType, Ticket, TicketMessage } from './types';

const MEERA = 'Meera Iyer', KABIR = 'Kabir Sethi', IRA = 'Ira Chatterjee', ADMIN = 'Aarav Mehta';
const ids: Record<string, string> = { [MEERA]: 's06', [KABIR]: 'sm1', [IRA]: 'sn2' };
const nameOf = (id: string) => initialCustomers.find((c) => c.id === id)?.name ?? '';
const photoOf = (productId: string) => `/${initialProducts.find((p) => p.id === productId)?.image ?? ''}`;
const line = (productId: string, quantity = 1, packId?: string): OrderLine => ({ productId, packId: packId ?? initialProducts.find((p) => p.id === productId)?.packs[0].id ?? '', quantity });

/** Orders from the last few days. They are outside today's numbers. */
function olderOrders(): Order[] {
  const make = (id: string, storeId: string, customerId: string, ago: number, lines: OrderLine[], packer: string, rider: string, method: Order['payment']['method'] = 'UPI'): Order => ({
    id, storeId, customerId, status: 'delivered', placedAt: START - ago, lines, payment: { method, state: 'paid' }, rider, events: eventsFor('delivered', START - ago, nameOf(customerId), packer, rider),
  });
  return [
    make('ZK-48063', 'indiranagar', 'c01', DAY - 7 * HOUR, [line('eggs', 1, '12-eggs'), line('curd'), line('onion')], 'Lakshmi Pillai', 'Ravi'),
    make('ZK-47600', 'jayanagar', 'c12', DAY + 3 * HOUR, [line('atta', 1, '5-kg'), line('sunflower-oil', 2), line('coffee'), line('laundry-liquid')], 'Tanvi Bhat', 'Deepak', 'Card'),
    make('ZK-46825', 'indiranagar', 'c02', 2 * DAY + 2 * HOUR, [line('tea'), line('banana'), line('chips', 2)], 'Imran Sheikh', 'Manju'),
  ];
}

/** Some of today's orders used a coupon. Orders with a ticket stay as they are, except one to try a fair refund on. */
function addCoupons(orders: Order[], tickets: Ticket[]) {
  const dice = seeded(501);
  const used = { ...past.used };
  orders.forEach((o) => {
    if (o.replaces || (o.id !== 'ZK-48314' && tickets.some((t) => t.orderId === o.id))) return;
    const must = o.id === 'ZK-48314';
    for (const offer of initialOffers) {
      if (!must && dice() > 0.11) continue;
      const coupon = couponFor(o, { ...offer, used: used[offer.code] ?? 0 }, initialProducts, initialSettings);
      if (!coupon) continue;
      o.coupon = coupon;
      used[offer.code] = (used[offer.code] ?? 0) + 1;
      return;
    }
  });
}

export function seedSupport(): { orders: Order[]; tickets: Ticket[] } {
  const orders = [...seedOrders(), ...olderOrders()];
  const tickets: Ticket[] = [];
  let n = 0;

  const give = (orderId: string, kind: Fix['kind'], lines: OrderLine[], ago: number, by: string, rest: Partial<Fix> = {}): Fix => {
    const i = orders.findIndex((o) => o.id === orderId);
    const at = START - ago * MINUTE;
    n += 1;
    const fix: Fix = { id: `fix-${n}`, kind, lines: rest.whole ? orders[i].lines : lines, items: valueOf(rest.whole ? orders[i].lines : lines, initialProducts), amount: refundAmount(orders[i], lines, !!rest.whole, initialProducts, initialSettings).total, state: 'done', askedBy: by, askedAt: at, ...rest };
    orders[i] = settle({ ...orders[i], fixes: [...(orders[i].fixes ?? []), fix], events: [...orders[i].events, { label: fixText(fix), at: fix.decidedAt ?? at, by: fix.decidedBy ?? by }] });
    return fix;
  };

  type Say = [from: TicketMessage['from'], by: string, ago: number, text: string, rest?: Partial<TicketMessage>];
  interface Make { customer: string; order?: string; problem: ProblemType; items?: OrderLine[]; wants?: Ticket['wants']; status: Ticket['status']; to?: string; speed: Ticket['speed']; says: Say[]; since?: number; solved?: number; fixes?: Fix[]; rest?: Partial<Ticket> }
  const add = ({ customer, order, problem, items = [], wants, status, to, speed, says, since, solved, fixes = [], rest }: Make) => {
    const at = (ago: number) => START - ago * MINUTE;
    const created = at(says[0][2]);
    const firstTeam = says.find((s) => s[0] !== 'shopper');
    const events: Ticket['events'] = [{ label: rest?.byPhone ? 'Ticket made from a phone call' : 'Ticket sent', at: created, by: rest?.byPhone ? to ?? MEERA : nameOf(customer) }];
    if (to) events.push({ label: `Assigned to ${to}`, at: firstTeam ? at(firstTeam[2] + 1) : created + 4 * MINUTE, by: to });
    fixes.forEach((f) => events.push({ label: fixText(f), at: f.decidedAt ?? f.askedAt, by: f.decidedBy ?? f.askedBy }));
    if (solved !== undefined) events.push({ label: 'Solved', at: at(solved), by: to ?? MEERA });
    if (rest?.reopened) events.push({ label: 'Shopper replied, opened again', at: at(since ?? 0), by: nameOf(customer) });
    tickets.push({
      id: '', customerId: customer, orderId: order, storeId: orders.find((o) => o.id === order)?.storeId, problem, lines: items, wants, status, assignedTo: to && ids[to], speed, createdAt: created,
      waitingSince: since === undefined ? undefined : at(since), solvedAt: status === 'solved' && solved !== undefined ? at(solved) : undefined,
      messages: says.map(([from, by, ago, text, more], i) => ({ id: `m${i}`, from, by, text, at: at(ago), ...more })), events: events.sort((a, b) => a.at - b.at), ...rest,
    });
  };
  const shopper = (id: string, ago: number, text: string, photos?: string[]): Say => ['shopper', nameOf(id), ago, text, photos && { photos }];
  const inOrder = (orderId: string, at = 0, quantity = 1): OrderLine => ({ ...orders.find((o) => o.id === orderId)!.lines[at], quantity });
  const item = (orderId: string, productId: string, quantity = 1): OrderLine => ({ ...(orders.find((o) => o.id === orderId)!.lines.find((l) => l.productId === productId) ?? line(productId)), quantity });

  /* On the way now: 5 minutes to answer */
  add({ customer: 'c18', order: 'ZK-48339', problem: 'other', status: 'new', speed: 'moving', since: 2, says: [shopper('c18', 2, 'Please ask the rider to come to the back gate. The front gate is closed today.')] });
  add({ customer: 'c02', order: 'ZK-48334', problem: 'late', status: 'new', speed: 'moving', since: 3, says: [shopper('c02', 3, 'My order is late. Where is it?')] });
  add({ customer: 'c12', order: 'ZK-48337', problem: 'payment', status: 'new', speed: 'moving', since: 4, says: [shopper('c12', 4, 'My card was charged two times for this order.')] });
  add({ customer: 'c16', order: 'ZK-48335', problem: 'late', status: 'new', speed: 'moving', since: 9, says: [shopper('c16', 9, 'The map has not moved for 8 minutes. I need the paneer for lunch.')] });

  /* Delivered: 1 hour to answer */
  add({
    customer: 'c02', order: 'ZK-48328', problem: 'damaged', items: [item('ZK-48328', 'atta')], wants: 'refund', status: 'progress', to: MEERA, speed: 'delivered',
    says: [shopper('c02', 31, 'One atta bag was torn. Half of the flour was in the delivery bag.', [photoOf('atta')]), ['team', MEERA, 20, 'Sorry about that, Sneha. I have asked for your refund. You will hear from me soon.']],
    fixes: [give('ZK-48328', 'refund', [item('ZK-48328', 'atta')], 18, MEERA, { state: 'waiting' })],
  });
  add({ customer: 'c06', order: 'ZK-48321', problem: 'damaged', items: [item('ZK-48321', 'chocolate')], wants: 'replacement', status: 'new', speed: 'delivered', since: 41, says: [shopper('c06', 41, 'The chocolate came melted and broken.', [photoOf('chocolate')])] });
  add({ customer: 'c05', order: 'ZK-48314', problem: 'missing', items: [item('ZK-48314', 'eggs')], wants: 'refund', status: 'progress', to: KABIR, speed: 'delivered', since: 76, says: [shopper('c05', 76, 'The eggs were not in the bag.')] });
  add({
    customer: 'c14', order: 'ZK-48310', problem: 'wrong', items: [inOrder('ZK-48310')], wants: 'replacement', status: 'progress', to: IRA, speed: 'delivered', rest: { store: 'asked' },
    says: [shopper('c14', 84, 'I got a different item. I did not order this.'), ['team', IRA, 66, 'Sorry, Reema. I am checking with the store and will write to you soon.'], ['note', IRA, 65, 'Can you check what was packed for this order?', { toStore: true }]],
  });
  add({
    customer: 'c11', order: 'ZK-48305', problem: 'damaged', items: [item('ZK-48305', 'spinach')], wants: 'refund', status: 'waiting', to: MEERA, speed: 'delivered',
    says: [shopper('c11', 102, 'The spinach was old and wet.'), ['team', MEERA, 71, 'Sorry to hear that, Abhishek. Can you send a photo of the spinach?']],
  });
  add({
    customer: 'c04', order: 'ZK-48295', problem: 'wrong', items: [inOrder('ZK-48295')], wants: 'refund', status: 'progress', to: KABIR, speed: 'delivered', rest: { store: 'answered' },
    says: [shopper('c04', 121, 'One item in the bag is not what I ordered.'), ['team', KABIR, 106, 'Thanks for telling us, Aditi. I am checking with the store.'], ['note', KABIR, 105, 'Was the right item on the shelf this morning?', { toStore: true }], ['note', 'Priya Nair', 88, 'We packed the wrong one by mistake. The right item is on the shelf.']],
  });
  add({ customer: 'c09', order: 'ZK-48259', problem: 'damaged', items: [item('ZK-48259', 'paneer')], wants: 'replacement', status: 'progress', to: MEERA, speed: 'delivered', since: 48, says: [shopper('c09', 48, 'The paneer pack was open. Please send a new one.', [photoOf('paneer')])] });

  /* A replacement that is being packed right now */
  const swap = inOrder('ZK-48266');
  const sent = give('ZK-48266', 'replacement', [swap], 1, MEERA, { orderId: 'ZK-48363' });
  add({
    customer: 'c08', order: 'ZK-48266', problem: 'missing', items: [swap], wants: 'replacement', status: 'progress', to: MEERA, speed: 'delivered', fixes: [sent], rest: { byPhone: true },
    says: [shopper('c08', 26, 'One item was not in the bag. I need it today.'), ['team', MEERA, 1, 'A new one is on its way, Nandini. You pay nothing.']],
  });

  add({
    customer: 'c15', order: 'ZK-48300', problem: 'missing', items: [inOrder('ZK-48300')], wants: 'refund', status: 'solved', to: KABIR, speed: 'delivered', solved: 92,
    says: [shopper('c15', 128, 'I paid for this but it was not in the bag.'), ['team', KABIR, 94, 'Sorry, Anirudh. I have refunded it. The money comes back in 1 to 3 days.']],
    fixes: [give('ZK-48300', 'refund', [inOrder('ZK-48300')], 95, KABIR)],
  });
  add({ customer: 'c13', order: 'ZK-48211', problem: 'late', status: 'solved', to: IRA, speed: 'moving', solved: 296, says: [shopper('c13', 310, 'It has been more than 15 minutes.'), ['team', IRA, 307, 'Sorry, Suresh. The rider is 2 minutes away.'], shopper('c13', 298, 'Got it, thank you.')] });

  /* Everything else: 24 hours to answer */
  add({ customer: 'c17', order: 'ZK-48242', problem: 'payment', wants: 'refund', status: 'new', speed: 'other', since: 73, says: [shopper('c17', 73, 'My order was cancelled. When do I get my money back?')] });
  add({ customer: 'c10', problem: 'other', status: 'new', speed: 'other', since: 5 * 60, says: [shopper('c10', 5 * 60, 'I have a new mobile number. How do I change it in my account?')] });
  add({ customer: 'c07', problem: 'payment', status: 'waiting', to: IRA, speed: 'other', says: [shopper('c07', 17 * 60, 'My coupon does not work.'), ['team', IRA, 16 * 60, 'Hi Devansh, which coupon did you try?']] });
  add({ customer: 'c20', problem: 'other', status: 'new', speed: 'other', since: 25 * 60, says: [shopper('c20', 25 * 60, 'Do you deliver to Banashankari?')] });
  add({ customer: 'c03', problem: 'other', status: 'solved', to: MEERA, speed: 'other', solved: 20 * 60, says: [shopper('c03', 26 * 60, 'The app closes when I open my cart.'), ['team', MEERA, 22 * 60, 'Please update the app, Rahul. The new version fixes this.'], shopper('c03', 21 * 60, 'It works now.')] });

  /* Older orders */
  add({
    customer: 'c01', order: 'ZK-48063', problem: 'missing', items: [item('ZK-48063', 'curd')], wants: 'refund', status: 'progress', to: IRA, speed: 'delivered', since: 34, solved: 15 * 60, rest: { reopened: true },
    says: [shopper('c01', 16 * 60, 'The curd was missing.'), ['team', IRA, 15 * 60 + 4, 'Sorry, Ishaan. I have refunded it.'], shopper('c01', 34, 'The money has not come yet.')],
    fixes: [give('ZK-48063', 'refund', [item('ZK-48063', 'curd')], 15 * 60 + 6, IRA)],
  });
  add({
    customer: 'c12', order: 'ZK-47600', problem: 'damaged', items: [item('ZK-47600', 'sunflower-oil')], wants: 'refund', status: 'solved', to: KABIR, speed: 'delivered', solved: 23 * 60,
    says: [shopper('c12', 26 * 60, 'One oil pack leaked. I want all my money back.'), ['team', KABIR, 24 * 60, 'Sorry, Mitali. I have refunded the oil. The other items were fine, so we can’t refund those.']],
    fixes: [give('ZK-47600', 'refund', [], 25 * 60 + 20, KABIR, { whole: true, state: 'declined', decidedBy: ADMIN, decidedAt: START - 25 * HOUR, reason: 'Only one item was damaged' }), give('ZK-47600', 'refund', [item('ZK-47600', 'sunflower-oil')], 24 * 60 + 5, KABIR)],
  });
  add({
    customer: 'c02', order: 'ZK-46825', problem: 'wrong', items: [item('ZK-46825', 'tea')], wants: 'refund', status: 'solved', to: MEERA, speed: 'delivered', solved: 49 * 60,
    says: [shopper('c02', 49 * 60 + 40, 'I ordered tea but got cookies.', [photoOf('cookies')]), ['team', MEERA, 49 * 60 + 5, 'Sorry, Sneha. I have refunded the tea. You can keep the cookies.']],
    fixes: [give('ZK-46825', 'refund', [item('ZK-46825', 'tea')], 49 * 60 + 8, MEERA)],
  });

  tickets.sort((a, b) => a.createdAt - b.createdAt).forEach((t, i) => { t.id = `TK-${1021 + i}`; });
  // Each refund and replacement knows its ticket
  orders.forEach((o, i) => { const t = tickets.find((x) => x.orderId === o.id); if (o.fixes && t) orders[i] = { ...o, fixes: o.fixes.map((f) => ({ ...f, ticketId: t.id })) }; });
  const first = orders.find((o) => o.id === 'ZK-48266')!;
  orders.unshift({
    id: 'ZK-48363', storeId: first.storeId, customerId: first.customerId, status: 'placed', placedAt: START - MINUTE, lines: [swap], payment: { method: first.payment.method, state: 'free' },
    replaces: { orderId: first.id, ticketId: first.fixes?.[0].ticketId }, events: [{ label: 'Order placed', at: START - MINUTE, by: MEERA }],
  });
  addCoupons(orders, tickets);
  return { orders, tickets: tickets.reverse() };
}
