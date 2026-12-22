import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { categories as initialCategories } from '@/data/shop';
import { type Category } from '@/zapkart';
import { defaultRoles, type Role } from '@admin/access/permissions';
import { initialCustomers, initialStaff, riders } from '@admin/data/people';
import { initialActivity, initialProducts, initialSettings } from '@admin/data/seed';
import { ApiError } from '@/api/client';
import { getOrder, moveOrder, toOrder, type ApiAdminOrder, type OrderMove } from '@admin/api/orders';
import * as support from '@admin/api/support';
import type { ApiPayout } from '@admin/api/payouts';
import type { Activity, ActivityArea, CatalogProduct, Customer, Fix, Inventory, Offer, Order, OrderLine, Partner, PlatformSettings, ProblemType, Staff, StockRecord, StoreRecord, SubCategory, Ticket, TicketMessage } from '@admin/data/types';
import { nextStatus } from '@admin/data/rules';
import { AdminDataCtx, NowCtx } from './contexts';

/**
 * The data every screen shares. Stores, stock, products, settings, orders, offers, support tickets,
 * refunds and payouts come from the API (the gates in App.tsx load them).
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
  /** Payouts as the API sends them (usePayouts turns them into the screens' shape). The list has no orders, refunds or history. */
  payouts: ApiPayout[];
  /** A payout with its orders, refunds and history, by number, once a detail page or an action fetched it. */
  payoutDetails: Record<string, ApiPayout>;
  /** An order from the API, by its number. */
  findOrder: (id: string | undefined) => Order | undefined;
  /** Tickets from the API replace the list (their shoppers join the shopper list); a changed one comes back through putTicket. */
  replaceTickets: (tickets: Ticket[], customers: Customer[]) => void;
  putTicket: (ticket: Ticket) => void;

  /** Offers from the API replace the list; a saved one comes back through putOffer. */
  replaceOffers: (offers: Offer[]) => void;
  putOffer: (offer: Offer) => void;
  removeOffer: (id: string) => void;
  replacePayouts: (list: ApiPayout[]) => void;
  /** A whole payout from the API (detail or the answer to an action). */
  putPayout: (payout: ApiPayout) => void;

  /** Moves an order one step on. API orders wait for the server; it fails with ORDER_MOVED if someone was quicker. */
  advanceOrder: (id: string, by: string) => Promise<void>;
  cancelOrder: (id: string, reason: string, by: string) => Promise<void>;
  /** Orders from the API replace the list; new ones and changes come in through putOrder. */
  replaceOrders: (orders: Order[], customers: Customer[]) => void;
  putOrder: (order: Order) => void;
  /**
   * Refund or replace. The server works out the amount and decides whether it waits for an admin.
   * A replacement becomes a free order and takes stock. Gives back the new refund as the server saved it.
   */
  giveBack: (orderId: string, what: Pick<Fix, 'kind' | 'lines' | 'whole' | 'ticketId'>) => Promise<Fix | undefined>;
  /** An admin says yes or no to a waiting one. */
  decideFix: (orderId: string, fixId: string, yes: boolean, reason?: string) => Promise<void>;
  restoreOrder: (order: Order) => void;

  /** A ticket for a phone call. Returns the new ticket's number. */
  addTicket: (ticket: { customerId: string; orderId?: string; problem: ProblemType; lines: OrderLine[]; wants?: 'refund' | 'replacement'; text: string; photos: string[] }) => Promise<string>;
  /** A reply to the shopper, a private note, or (a note with toStore) a question for the store. */
  addMessage: (ticketId: string, message: Pick<TicketMessage, 'from' | 'text' | 'photos' | 'toStore'>, options?: { waitForShopper?: boolean }) => Promise<void>;
  assignTicket: (ticketId: string, to: { id: string } | undefined) => Promise<void>;
  solveTicket: (ticketId: string) => Promise<void>;
  reopenTicket: (ticketId: string) => Promise<void>;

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

/** The current time. Kept apart from the data, so a tick only updates the parts that show a time. */
export const useNow = () => useContext(NowCtx);

export function useAdmin(): AdminDataValue {
  const v = useContext(AdminDataCtx);
  if (!v) throw new Error('useAdmin must be used inside <AdminDataProvider>.');
  return v;
}

/** Items picked by hand have no server pack id: take it from the same line on the order. */
const withPackIds = (order: Order | undefined, lines: OrderLine[]) =>
  lines.map((l) => ({ ...l, dbPackId: l.dbPackId ?? order?.lines.find((x) => x.productId === l.productId && x.packId === l.packId)?.dbPackId }));

const upsert = <T extends { id: string }>(list: T[], item: T) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]);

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
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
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
  const replaceTickets = useCallback((list: Ticket[], shoppers: Customer[]) => {
    setTickets(list);
    // Shoppers who only wrote to us (no order in the list) join too, so their names show
    setCustomers((now) => [...now, ...shoppers.filter((c) => !now.some((x) => x.id === c.id))]);
  }, []);
  const putTicket = useCallback((ticket: Ticket) => setTickets((list) => upsert(list, ticket)), []);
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
  const [offers, setOffers] = useState<Offer[]>([]);
  const replaceOffers = useCallback((list: Offer[]) => setOffers(list), []);
  const putOffer = useCallback((offer: Offer) => setOffers((list) => upsert(list, offer)), []);
  const removeOffer = useCallback((id: string) => setOffers((list) => list.filter((o) => o.id !== id)), []);
  const [payouts, setPayouts] = useState<ApiPayout[]>([]);
  const [payoutDetails, setPayoutDetails] = useState<Record<string, ApiPayout>>({});
  const replacePayouts = useCallback((list: ApiPayout[]) => setPayouts(list), []);
  const putPayout = useCallback((p: ApiPayout) => {
    setPayoutDetails((all) => ({ ...all, [p.id]: p }));
    setPayouts((list) => list.map((x) => (x.id === p.id ? p : x)));
  }, []);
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
    const findOrder = (id: string | undefined) => orders.find((o) => o.id === id);
    const moveStock = (storeId: string, lines: OrderLine[], way: 1 | -1) => setInventory((inv) => {
      const shelf = { ...inv[storeId] };
      lines.forEach((l) => {
        const sku = `${l.productId}/${l.packId}`;
        if (shelf[sku]) shelf[sku] = { ...shelf[sku], stock: Math.max(0, shelf[sku].stock + way * l.quantity) };
      });
      return { ...inv, [storeId]: shelf };
    });
    const showTicket = (t: support.ApiTicket) => putTicket(support.toTicket(t, products));
    /** A ticket changed on the server because of something else (a refund, a cancelled replacement): show it now. */
    const refreshTicket = (id: string | undefined) => { if (id) void support.getTicket(id).then(showTicket, () => undefined); };
    /** The server's answer to a refund: the order with its refunds, and the free replacement order if one went out. */
    const showFix = (answer: support.FixAnswer) => {
      const order = toOrder(answer.order, products);
      putOrder(order);
      if (answer.replacement) {
        const free = toOrder(answer.replacement, products);
        putOrder(free);
        moveStock(free.storeId, free.lines, -1); // the server took it off the shelf
      }
      return order;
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
      if (fresh.status === 'cancelled' && order.status !== 'cancelled') {
        moveStock(order.storeId, order.lines, 1);
        // A cancelled replacement: the first order can give those items back again, and the ticket opens again
        if (fresh.replaces) {
          void getOrder(fresh.replaces.orderId).then((o: ApiAdminOrder) => putOrder(toOrder(o, products)), () => undefined);
          refreshTicket(fresh.replaces.ticketId);
        }
      }
    };

    return {
      partners, stores, staff, roles, orders, inventory, products, categories, subCategories, customers, activity, settings, tickets, offers, payouts, payoutDetails, findOrder,
      replaceOrders, putOrder, replaceTickets, putTicket, replacePayouts, putPayout,

      advanceOrder: async (id) => {
        const order = orders.find((o) => o.id === id);
        if (!order) return;
        const to = nextStatus(order.status);
        if (!to || to === 'placed' || to === 'cancelled') return;
        // The rider is picked from today's riders, like the design does. Rider accounts come in a later phase.
        await sendMove(order, to === 'out_for_delivery' ? { to, riderName: riders[(order.dbId ?? 0) % riders.length] } : { to });
      },
      cancelOrder: async (id, reason) => {
        const order = orders.find((o) => o.id === id);
        if (!order) return;
        await sendMove(order, { to: 'cancelled', reason });
      },

      giveBack: async (orderId, what) => {
        const answer = await support.createFix(orderId, { ...what, lines: withPackIds(findOrder(orderId), what.lines) });
        const order = showFix(answer);
        refreshTicket(what.ticketId);
        return order.fixes?.at(-1);
      },
      decideFix: async (orderId, fixId, yes, reason) => {
        const ticketId = findOrder(orderId)?.fixes?.find((f) => f.id === fixId)?.ticketId;
        try {
          if (yes) showFix(await support.approveFix(fixId));
          else putOrder(toOrder(await support.declineFix(fixId, reason ?? ''), products));
        } catch (error) {
          // Someone else answered first: show the order as it is now, then say why it failed
          if (error instanceof ApiError && error.code === 'FIX_MOVED') await getOrder(orderId).then((o) => putOrder(toOrder(o, products)), () => undefined);
          throw error;
        }
        refreshTicket(ticketId);
      },
      restoreOrder: putOrder,

      addTicket: async ({ customerId, ...t }) => {
        const made = await support.createTicket({ ...t, lines: withPackIds(t.orderId ? findOrder(t.orderId) : undefined, t.lines), customerDbId: Number(customerId.replace(/\D/g, '')) });
        showTicket(made);
        return made.id;
      },
      addMessage: async (ticketId, message, { waitForShopper } = {}) => {
        const kind = message.from === 'team' ? 'reply' : message.toStore ? 'store' : 'note';
        showTicket(await support.sendMessage(ticketId, { kind, text: message.text, photos: message.photos, waitForShopper }));
      },
      assignTicket: async (ticketId, to) => showTicket(await support.assignTicket(ticketId, to?.id)),
      solveTicket: async (ticketId) => showTicket(await support.solveTicket(ticketId)),
      reopenTicket: async (ticketId) => showTicket(await support.reopenTicket(ticketId)),

      // The server writes the activity log for offers
      replaceOffers, putOffer, removeOffer,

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
  }, [partners, stores, staff, roles, orders, inventory, products, categories, subCategories, customers, activity, settings, tickets, offers, payouts, payoutDetails, log, replaceSettings, replaceStores, putStore, replacePartners, putPartner, replaceInventory, putStock, putHidden,
    replaceCatalog, putProducts, replaceCategories, putCategory, removeCategory, putSubCategory, removeSubCategory, replaceOrders, putOrder, replaceTickets, putTicket, replaceOffers, putOffer, removeOffer, replacePayouts, putPayout]);

  return <AdminDataCtx.Provider value={value}><NowCtx.Provider value={now}>{children}</NowCtx.Provider></AdminDataCtx.Provider>;
}
