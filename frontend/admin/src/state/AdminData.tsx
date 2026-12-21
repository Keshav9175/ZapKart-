import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { categories as initialCategories } from '@/data/shop';
import { type Category } from '@/zapkart';
import { defaultRoles, type Role } from '@admin/access/permissions';
import { initialCustomers, initialStaff, riders } from '@admin/data/people';
import { initialActivity, initialProducts, initialSettings, pastOrder } from '@admin/data/seed';
import { ApiError } from '@/api/client';
import { getOrder, moveOrder, toOrder, type OrderMove } from '@admin/api/orders';
import { initialOffers } from '@admin/data/offers';
import { seedPayouts } from '@admin/data/payouts';
import { seedSupport } from '@admin/data/ticketSeed';
import type { Activity, ActivityArea, CatalogProduct, Customer, Fix, Inventory, Offer, Order, OrderLine, OrderStatus, Partner, PayoutRecord, PlatformSettings, Staff, StockRecord, StoreRecord, SubCategory, Ticket, TicketMessage } from '@admin/data/types';
import { nextStatus, statusInfo } from '@admin/data/rules';
import { fixText, settle, valueOf } from '@admin/data/support';
import { AdminDataCtx, NowCtx } from './contexts';

/**
 * The data every screen shares. Stores, stock, products, settings and orders come from the API
 * (the gates in App.tsx load them). Support tickets, refunds, offers and payouts are still sample data
 * that lives in memory: changes to them reset when the page reloads.
 */
export interface AdminDataValue {
  partners: Partner[];
  stores: StoreRecord[];
  staff: Staff[];
  roles: Role[];
  /** Orders from the API, for the stores this person may see. */
  orders: Order[];
  inventory: Inventory;
  products: CatalogProduct[];
  /** Their sub-category names come from subCategories. */
  categories: Category[];
  subCategories: SubCategory[];
  customers: Customer[];
  activity: Activity[];
  tickets: Ticket[];
  settings: PlatformSettings;
  offers: Offer[];
  /** What people decided. The numbers come from usePayouts. */
  payouts: PayoutRecord[];
  /** An order from the API, or a sample one a support ticket points at, by its number. */
  findOrder: (id: string | undefined) => Order | undefined;

  saveOffer: (offer: Offer, by: string, did?: string) => void;
  deleteOffer: (id: string, by: string) => void;
  /** `did` goes into the payout history and the activity log. */
  savePayout: (id: string, change: Partial<PayoutRecord>, did: string, by: string) => void;

  /** Moves an order one step on. API orders wait for the server; it fails with ORDER_MOVED if someone was quicker. */
  advanceOrder: (id: string, by: string) => Promise<void>;
  cancelOrder: (id: string, reason: string, by: string) => Promise<void>;
  /** Orders from the API replace the list; new ones and changes come in through putOrder. */
  replaceOrders: (orders: Order[], customers: Customer[]) => void;
  putOrder: (order: Order) => void;
  /** Refund or replace. Waits for an admin when `waits` is set. A replacement becomes a free order and takes stock. */
  giveBack: (orderId: string, what: Pick<Fix, 'kind' | 'lines' | 'whole' | 'amount' | 'ticketId'>, by: string, waits: boolean) => void;
  /** An admin says yes or no to a waiting one. */
  decideFix: (orderId: string, fixId: string, yes: boolean, by: string, reason?: string) => void;
  restoreOrder: (order: Order) => void;

  /** Returns the new ticket's number. */
  addTicket: (ticket: Omit<Ticket, 'id' | 'createdAt' | 'messages' | 'events'> & { text: string; photos: string[] }, by: string) => string;
  /** A reply to the shopper or a private note. */
  addMessage: (ticketId: string, message: Pick<TicketMessage, 'from' | 'text' | 'photos' | 'toStore'>, by: Staff, options?: { waitForShopper?: boolean; fromStore?: boolean }) => void;
  assignTicket: (ticketId: string, to: Staff | undefined, by: string) => void;
  solveTicket: (ticketId: string, by: string) => void;
  reopenTicket: (ticketId: string, by: string) => void;

  /* Stores, businesses and stock come from the API (StoresGate in App.tsx). Pages send changes
     to the API, then put the server's answer here, so every screen shows it at once. */
  replaceStores: (stores: StoreRecord[]) => void;
  putStore: (store: StoreRecord) => void;
  replacePartners: (partners: Partner[]) => void;
  putPartner: (partner: Partner) => void;
  replaceInventory: (inventory: Inventory) => void;
  putStock: (storeId: string, sku: string, record: StockRecord) => void;
  putHidden: (storeId: string, skus: string[], hidden: boolean) => void;

  /* Products and categories come from the API too (StoresGate in App.tsx loads them). Pages send a change
     to the API, then put the server's answer here. The server writes the activity log. */
  replaceCatalog: (catalog: { products: CatalogProduct[]; categories: Category[]; subCategories: SubCategory[] }) => void;
  /** Adds or replaces products (matched by slug). */
  putProducts: (products: CatalogProduct[]) => void;
  /** The full list, in the website's order. */
  replaceCategories: (categories: Category[]) => void;
  putCategory: (category: Category) => void;
  removeCategory: (id: string) => void;
  /** `before` = its name before a rename, so products in it show the new name. */
  putSubCategory: (sub: SubCategory, beforeName?: string) => void;
  removeSubCategory: (id: string) => void;

  saveStaff: (person: Staff, by: string) => void;
  saveRole: (role: Role, by: string) => void;
  deleteRole: (id: string, by: string) => void;
  setBlocked: (customerId: string, blocked: boolean, by: string) => void;
  saveSettings: (settings: PlatformSettings, by: string) => void;
  /** Settings the API sent: replaces the sample values without writing to the sample activity log. */
  replaceSettings: (change: Partial<PlatformSettings>) => void;
}

let firstPayouts: PayoutRecord[] | undefined;
const seedPay = () => (firstPayouts ??= seedPayouts(initialProducts, initialSettings));

/** The current time. Kept apart from the data, so a tick only updates the parts that show a time. */
export const useNow = () => useContext(NowCtx);

export function useAdmin(): AdminDataValue {
  const v = useContext(AdminDataCtx);
  if (!v) throw new Error('useAdmin must be used inside <AdminDataProvider>.');
  return v;
}

/** Sample tickets and the sample orders they point at are made together. */
let seeded: ReturnType<typeof seedSupport> | undefined;
const seed = () => (seeded ??= seedSupport());

const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]);

/** Same as upsert, but new ones go last: history reads in order. */
const upsertLast = (list: Fix[], fix: Fix) => (list.some((f) => f.id === fix.id) ? list.map((f) => (f.id === fix.id ? fix : f)) : [...list, fix]);

/** One record per sub-category name, linked to every category that shows it. */
function seedSubCategories(): SubCategory[] {
  const list: SubCategory[] = [];
  initialCategories.forEach((c) => c.subcategories.forEach((name) => {
    const same = list.find((s) => s.name === name);
    if (same) same.categoryIds.push(c.id);
    else list.push({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, categoryIds: [c.id], image: initialProducts.find((p) => p.categoryId === c.id && p.subcategory === name && p.image)?.image ?? '' });
  }));
  return list;
}

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState(Date.now);
  const clock = useRef(Date.now());
  // Filled from the API after login. Sample orders and tickets still point at the sample stores' names,
  // which the database seed uses too (npm run db:seed).
  const [partners, setPartners] = useState<Partner[]>([]);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [staff, setStaff] = useState(initialStaff);
  const [roles, setRoles] = useState(defaultRoles);
  // Real orders come from the API. Sample orders stay only for the sample support tickets that point at them.
  const [orders, setOrders] = useState<Order[]>([]);
  const [sampleOrders, setSampleOrders] = useState(() => seed().orders);
  const [tickets, setTickets] = useState(() => seed().tickets);
  const [inventory, setInventory] = useState<Inventory>({});
  const [products, setProducts] = useState(initialProducts);
  const [plainCategories, setCategories] = useState<Category[]>(initialCategories);
  const [subCategories, setSubCategories] = useState(seedSubCategories);
  const categories = useMemo(() => plainCategories.map((c) => ({ ...c, subcategories: subCategories.filter((s) => s.categoryIds.includes(c.id)).map((s) => s.name) })), [plainCategories, subCategories]);
  const [customers, setCustomers] = useState(initialCustomers);
  const replaceOrders = useCallback((list: Order[], shoppers: Customer[]) => {
    setOrders(list);
    // Real shoppers join the list (matched by id), so names show on the board and the Shoppers page
    setCustomers((now) => [...shoppers.map((c) => ({ ...c, blocked: now.find((x) => x.id === c.id)?.blocked })), ...now.filter((x) => !shoppers.some((c) => c.id === x.id))]);
  }, []);
  const putOrder = useCallback((order: Order) => setOrders((list) => (list.some((o) => o.id === order.id) ? list.map((o) => (o.id === order.id ? order : o)) : [order, ...list])), []);
  const [activity, setActivity] = useState(initialActivity);
  const [settings, setSettings] = useState(initialSettings);
  // Kept the same between renders, so code that loads settings when it changes runs only once
  const replaceSettings = useCallback((change: Partial<PlatformSettings>) => setSettings((s) => ({ ...s, ...change })), []);
  const replaceStores = useCallback((list: StoreRecord[]) => setStores(list), []);
  const putStore = useCallback((store: StoreRecord) => setStores((list) => (list.some((s) => s.id === store.id) ? list.map((s) => (s.id === store.id ? store : s)) : [...list, store])), []);
  const replacePartners = useCallback((list: Partner[]) => setPartners(list), []);
  const putPartner = useCallback((partner: Partner) => setPartners((list) => upsert(list, partner)), []);
  const replaceInventory = useCallback((inv: Inventory) => setInventory(inv), []);
  const putStock = useCallback((storeId: string, sku: string, record: StockRecord) => setInventory((inv) => ({ ...inv, [storeId]: { ...inv[storeId], [sku]: record } })), []);
  const putHidden = useCallback((storeId: string, skus: string[], hidden: boolean) => setInventory((inv) => {
    const shelf = { ...inv[storeId] };
    skus.forEach((sku) => { if (shelf[sku]) shelf[sku] = { ...shelf[sku], hidden }; });
    return { ...inv, [storeId]: shelf };
  }), []);
  const replaceCatalog = useCallback((c: { products: CatalogProduct[]; categories: Category[]; subCategories: SubCategory[] }) => {
    setProducts(c.products);
    setCategories(c.categories);
    setSubCategories(c.subCategories);
  }, []);
  const putProducts = useCallback((list: CatalogProduct[]) => setProducts((now) => {
    const fresh = list.filter((p) => !now.some((x) => x.id === p.id));
    return [...fresh, ...now.map((x) => list.find((p) => p.id === x.id) ?? x)];
  }), []);
  const replaceCategories = useCallback((list: Category[]) => setCategories(list), []);
  const putCategory = useCallback((category: Category) => setCategories((list) => (list.some((c) => c.id === category.id) ? list.map((c) => (c.id === category.id ? category : c)) : [...list, category])), []);
  const removeCategory = useCallback((id: string) => setCategories((list) => list.filter((c) => c.id !== id)), []);
  const putSubCategory = useCallback((sub: SubCategory, beforeName?: string) => {
    setSubCategories((list) => (list.some((s) => s.id === sub.id) ? list.map((s) => (s.id === sub.id ? sub : s)) : [...list, sub]));
    // Products keep the sub-category's name, so a rename reaches them here (the database links them by id)
    if (beforeName && beforeName !== sub.name) setProducts((list) => list.map((p) => (p.subcategory === beforeName && sub.categoryIds.includes(p.categoryId) ? { ...p, subcategory: sub.name } : p)));
  }, []);
  const removeSubCategory = useCallback((id: string) => setSubCategories((list) => list.filter((s) => s.id !== id)), []);
  const [offers, setOffers] = useState(initialOffers);
  const [payouts, setPayouts] = useState(seedPay);
  const seq = useRef(0);

  // Time moves on while the page is open, so waiting orders really get older.
  useEffect(() => {
    const id = window.setInterval(() => {
      clock.current = Date.now();
      setNow(clock.current);
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const log = useCallback((who: string, text: string, area: ActivityArea, storeId?: string) => {
    seq.current += 1;
    const id = `new-${seq.current}`;
    setActivity((list) => [{ id, who, text, area, storeId, at: clock.current }, ...list]);
  }, []);

  const value = useMemo<AdminDataValue>(() => {
    const findOrder = (id: string | undefined) => orders.find((o) => o.id === id) ?? sampleOrders.find((o) => o.id === id) ?? pastOrder(id);
    const moveStock = (storeId: string, lines: OrderLine[], way: 1 | -1) => setInventory((inv) => {
      const shelf = { ...inv[storeId] };
      lines.forEach((l) => {
        const sku = `${l.productId}/${l.packId}`;
        if (shelf[sku]) shelf[sku] = { ...shelf[sku], stock: Math.max(0, shelf[sku].stock + way * l.quantity) };
      });
      return { ...inv, [storeId]: shelf };
    });
    const changeTicket = (id: string | undefined, next: (t: Ticket) => Partial<Ticket>, label?: string, by = '') => {
      if (!id) return;
      setTickets((list) => list.map((t) => (t.id === id ? { ...t, ...next(t), events: label ? [...t.events, { label, at: clock.current, by }] : t.events } : t)));
    };
    const ticketStore = (id: string) => tickets.find((t) => t.id === id)?.storeId;
    /** Saves a refund or replacement on its order, and tells the order history, the ticket and the activity log. */
    const saveFix = (order: Order, fix: Fix, by: string) => {
      let done = fix;
      let extra: Order[] = [];
      if (fix.kind === 'replacement' && fix.state === 'done') {
        const id = `ZK-${Math.max(...sampleOrders.map((o) => Number(o.id.slice(3)))) + 1}`;
        done = { ...fix, orderId: id };
        extra = [{ id, storeId: order.storeId, customerId: order.customerId, status: 'placed', placedAt: clock.current, lines: fix.lines, payment: { method: order.payment.method, state: 'free' }, replaces: { orderId: order.id, ticketId: fix.ticketId }, events: [{ label: 'Order placed', at: clock.current, by }] }];
        moveStock(order.storeId, fix.lines, -1);
      }
      const text = fixText(done);
      // An older order joins the list once something changes on it
      setSampleOrders((list) => [...extra, ...(list.some((o) => o.id === order.id) ? list : [...list, order]).map((o) => (o.id === order.id ? settle({ ...o, fixes: upsertLast(o.fixes ?? [], done), events: [...o.events, { label: text, at: clock.current, by }] }) : o))]);
      changeTicket(done.ticketId, (t) => (t.status === 'new' ? { status: 'progress' } : {}), text, by);
      log(by, `${text} (${order.id})`, 'orders', order.storeId);
    };

    const advanceSample = (id: string, by: string) => {
      const order = sampleOrders.find((o) => o.id === id);
      const to = order && nextStatus(order.status);
      if (!order || !to) return;
      const rider = to === 'out_for_delivery' ? riders[Number(id.slice(-1)) % riders.length] : order.rider;
      setSampleOrders((list) => list.map((o): Order => (o.id === id ? {
        ...o, status: to, rider,
        payment: to === 'delivered' && o.payment.state === 'due' ? { ...o.payment, state: 'paid' } : o.payment,
        events: [...o.events, { label: statusInfo[to].event, at: clock.current, by: to === 'delivered' && rider ? rider : by }],
      } : o)));
    };
    const cancelSample = (id: string, reason: string, by: string) => {
      const order = sampleOrders.find((o) => o.id === id);
      if (!order) return;
      setSampleOrders((list) => list.map((o): Order => (o.id === id ? {
        ...o, status: 'cancelled' as OrderStatus, cancelReason: reason,
        payment: o.payment.state === 'paid' ? { ...o.payment, state: 'refund-requested' } : o.payment,
        events: [...o.events, { label: `Cancelled: ${reason.toLowerCase()}`, at: clock.current, by }],
      } : o)));
      moveStock(order.storeId, order.lines, 1);
      // The shopper still has the problem, so the item and the ticket open again
      if (order.replaces) {
        const { orderId, ticketId } = order.replaces;
        const label = `Replacement ${id} was cancelled`;
        setSampleOrders((list) => list.map((o) => (o.id === orderId ? settle({ ...o, fixes: o.fixes?.map((f): Fix => (f.orderId === id ? { ...f, state: 'declined' } : f)), events: [...o.events, { label, at: clock.current, by }] }) : o)));
        changeTicket(ticketId, (t) => (t.status === 'solved' ? { status: 'progress', reopened: true, solvedAt: undefined } : {}), label, by);
      }
      log(by, `Cancelled ${id}: ${reason.toLowerCase()}`, 'orders', order.storeId);
    };
    /** Sends one move to the API and shows the server's answer. */
    const sendMove = async (order: Order, move: OrderMove) => {
      const answer = await moveOrder(order.id, move).catch(async (error: unknown) => {
        // Someone else moved it first (or the shopper cancelled): show how it is now, then say why it failed
        if (error instanceof ApiError && error.code === 'ORDER_MOVED') await getOrder(order.id).then((o) => putOrder(toOrder(o, products)), () => undefined);
        throw error;
      });
      const fresh = toOrder(answer, products);
      putOrder(fresh);
      // A cancel puts the items back on the shelf
      if (fresh.status === 'cancelled' && order.status !== 'cancelled') moveStock(order.storeId, order.lines, 1);
    };

    return {
      partners, stores, staff, roles, orders, inventory, products, categories, subCategories, customers, activity, settings, tickets, offers, payouts, findOrder,
      replaceOrders, putOrder,

      advanceOrder: async (id, by) => {
        const order = orders.find((o) => o.id === id);
        if (!order) return advanceSample(id, by);
        const to = nextStatus(order.status);
        if (!to || to === 'placed' || to === 'cancelled') return;
        // The rider is picked from today's riders, like the design does. Rider accounts come in a later phase.
        await sendMove(order, to === 'out_for_delivery' ? { to, riderName: riders[(order.dbId ?? 0) % riders.length] } : { to });
      },
      cancelOrder: async (id, reason, by) => {
        const order = orders.find((o) => o.id === id);
        if (!order) return cancelSample(id, reason, by);
        await sendMove(order, { to: 'cancelled', reason });
      },

      giveBack: (orderId, what, by, waits) => {
        const order = findOrder(orderId);
        if (!order) return;
        seq.current += 1;
        saveFix(order, { ...what, items: valueOf(what.lines, products), id: `fix-new-${seq.current}`, state: waits ? 'waiting' : 'done', askedBy: by, askedAt: clock.current }, by);
      },
      decideFix: (orderId, fixId, yes, by, reason) => {
        const order = sampleOrders.find((o) => o.id === orderId);
        const fix = order?.fixes?.find((f) => f.id === fixId);
        if (order && fix) saveFix(order, { ...fix, state: yes ? 'done' : 'declined', decidedBy: by, decidedAt: clock.current, reason }, by);
      },
      restoreOrder: (order) => setSampleOrders((list) => list.map((o) => (o.id === order.id ? order : o))),

      addTicket: ({ text, photos, ...ticket }, by) => {
        const id = `TK-${Math.max(1000, ...tickets.map((x) => Number(x.id.slice(3)))) + 1}`;
        const at = clock.current;
        const who = customers.find((c) => c.id === ticket.customerId)?.name ?? 'Shopper';
        setTickets((list) => [{ ...ticket, id, createdAt: at, messages: [{ id: 'm0', from: 'shopper', by: who, text, photos, at }], events: [{ label: ticket.byPhone ? 'Ticket made from a phone call' : 'Ticket sent', at, by }] }, ...list]);
        log(by, `Made the ticket ${id} for ${who}`, 'support', ticket.storeId);
        return id;
      },
      addMessage: (ticketId, message, by, { waitForShopper, fromStore } = {}) => {
        const reply = message.from === 'team';
        changeTicket(ticketId, (x) => ({
          messages: [...x.messages, { ...message, id: `m${x.messages.length}`, by: by.name, at: clock.current }],
          // Answering stops the clock, and makes it yours if nobody has it
          ...((reply || message.toStore) && { assignedTo: x.assignedTo ?? by.id, status: waitForShopper || (message.toStore && x.status === 'waiting') ? 'waiting' : 'progress' }),
          ...(reply && { waitingSince: undefined }),
          ...(message.toStore && { store: 'asked' }),
          ...(fromStore && x.store === 'asked' && { store: 'answered' }),
        }), message.toStore ? 'Asked the store' : fromStore ? 'Store answered' : reply ? (waitForShopper ? 'Replied, waiting for shopper' : 'Replied') : undefined, by.name);
      },
      assignTicket: (ticketId, to, by) => {
        changeTicket(ticketId, (x) => ({ assignedTo: to?.id, status: to && x.status === 'new' ? 'progress' : x.status }), to ? `Assigned to ${to.name}` : 'Nobody is assigned', by);
        log(by, to ? `Assigned ${ticketId} to ${to.name}` : `Took everyone off ${ticketId}`, 'support', ticketStore(ticketId));
      },
      solveTicket: (ticketId, by) => {
        changeTicket(ticketId, () => ({ status: 'solved', solvedAt: clock.current, waitingSince: undefined, store: undefined }), 'Solved', by);
        // Solved without giving money back: the order is simply paid again
        const order = tickets.find((x) => x.id === ticketId)?.orderId;
        if (order) setSampleOrders((list) => list.map((o) => (o.id === order ? settle(o) : o)));
        log(by, `Solved ${ticketId}`, 'support', ticketStore(ticketId));
      },
      reopenTicket: (ticketId, by) => {
        changeTicket(ticketId, () => ({ status: 'progress', solvedAt: undefined, reopened: true }), 'Opened again', by);
        log(by, `Opened ${ticketId} again`, 'support', ticketStore(ticketId));
      },

      saveOffer: (offer, by, did) => {
        const isNew = !offers.some((o) => o.id === offer.id);
        const id = offer.id || `OF-${Math.max(100, ...offers.map((o) => Number(o.id.slice(3)))) + 1}`;
        setOffers((list) => upsert(list, { ...offer, id }));
        log(by, did ?? `${isNew ? 'Added' : 'Updated'} the offer ${offer.code}`, 'offers');
      },
      deleteOffer: (id, by) => {
        log(by, `Deleted the offer ${offers.find((o) => o.id === id)?.code ?? id}`, 'offers');
        setOffers((list) => list.filter((o) => o.id !== id));
      },
      savePayout: (id, change, did, by) => {
        setPayouts((list) => list.map((p) => (p.id === id ? { ...p, ...change, events: [...p.events, { label: did, at: clock.current, by }] } : p)));
        log(by, `${did} (${id})`, 'payouts');
      },

      saveStaff: (person, by) => {
        const before = staff.find((s) => s.id === person.id);
        setStaff((list) => upsert(list, person));
        const role = roles.find((r) => r.id === person.roleId)?.name ?? 'staff';
        const text = !before ? `Invited ${person.name} as ${role}`
          : before.status !== person.status && person.status === 'off' ? `Turned off access for ${person.name}`
          : before.status === 'off' && person.status === 'active' ? `Turned on access for ${person.name}`
          : `Updated ${person.name}: ${role}`;
        log(by, text, 'staff', person.storeIds[0]);
      },
      saveRole: (role, by) => {
        const isNew = !roles.some((r) => r.id === role.id);
        setRoles((list) => (isNew ? [...list, role] : upsert(list, role)));
        log(by, `${isNew ? 'Created' : 'Updated'} the role ${role.name}`, 'staff');
      },
      deleteRole: (id, by) => {
        log(by, `Deleted the role ${roles.find((r) => r.id === id)?.name ?? id}`, 'staff');
        setRoles((list) => list.filter((r) => r.id !== id));
      },
      setBlocked: (id, blocked, by) => {
        setCustomers((list) => list.map((c) => (c.id === id ? { ...c, blocked } : c)));
        log(by, `${blocked ? 'Blocked' : 'Unblocked'} ${customers.find((c) => c.id === id)?.name ?? 'a shopper'}`, 'orders');
      },
      saveSettings: (next, by) => {
        setSettings(next);
        log(by, 'Changed platform settings', 'settings');
      },
      replaceSettings, replaceStores, putStore, replacePartners, putPartner, replaceInventory, putStock, putHidden,
      replaceCatalog, putProducts, replaceCategories, putCategory, removeCategory, putSubCategory, removeSubCategory,
    };
  }, [partners, stores, staff, roles, orders, sampleOrders, inventory, products, categories, subCategories, customers, activity, settings, tickets, offers, payouts, log, replaceSettings, replaceStores, putStore, replacePartners, putPartner, replaceInventory, putStock, putHidden,
    replaceCatalog, putProducts, replaceCategories, putCategory, removeCategory, putSubCategory, removeSubCategory, replaceOrders, putOrder]);

  return <AdminDataCtx.Provider value={value}><NowCtx.Provider value={now}>{children}</NowCtx.Provider></AdminDataCtx.Provider>;
}
