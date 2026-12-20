import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { categories as initialCategories } from '@/data/shop';
import { type Category } from '@/zapkart';
import { defaultRoles, type Role } from '@admin/access/permissions';
import { START } from '@admin/data/clock';
import { initialCustomers, initialStaff, riders } from '@admin/data/people';
import { initialActivity, initialProducts, initialSettings, pastOrder, seedInventory } from '@admin/data/seed';
import { initialOffers } from '@admin/data/offers';
import { seedPayouts } from '@admin/data/payouts';
import { initialPartners } from '@admin/data/partners';
import { initialStores } from '@admin/data/stores';
import { seedSupport } from '@admin/data/ticketSeed';
import type { Activity, ActivityArea, CatalogProduct, Customer, Fix, Inventory, Offer, Order, OrderLine, OrderStatus, Partner, PayoutRecord, PlatformSettings, Staff, StoreRecord, StoreStatus, SubCategory, Ticket, TicketMessage } from '@admin/data/types';
import { nextStatus, statusInfo } from '@admin/data/rules';
import { fixText, settle, valueOf } from '@admin/data/support';
import { AdminDataCtx, NowCtx } from './contexts';

/**
 * All prototype data lives in memory. Changes feel real while you click around and
 * reset when the page reloads. Nothing is sent anywhere.
 */
export interface AdminDataValue {
  partners: Partner[];
  stores: StoreRecord[];
  staff: Staff[];
  roles: Role[];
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
  /** Today's orders, and older ones by their number. */
  findOrder: (id: string | undefined) => Order | undefined;

  saveOffer: (offer: Offer, by: string, did?: string) => void;
  deleteOffer: (id: string, by: string) => void;
  /** `did` goes into the payout history and the activity log. */
  savePayout: (id: string, change: Partial<PayoutRecord>, did: string, by: string) => void;

  advanceOrder: (id: string, by: string) => void;
  cancelOrder: (id: string, reason: string, by: string) => void;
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

  setStock: (storeId: string, sku: string, stock: number, why: { by: string; text: string }) => void;
  setReorderAt: (storeId: string, sku: string, reorderAt: number) => void;
  setHidden: (storeId: string, skus: string[], hidden: boolean, by: string) => void;

  setStoreStatus: (id: string, status: StoreStatus, by: string, reason?: string) => void;
  saveStore: (store: StoreRecord, by: string) => void;

  savePartner: (partner: Partner, by: string) => void;

  saveProduct: (product: CatalogProduct, by: string) => void;
  setProductStatus: (ids: string[], status: CatalogProduct['status'], by: string) => void;
  saveCategory: (category: Category, by: string) => void;
  moveCategory: (id: string, step: -1 | 1) => void;
  deleteCategory: (id: string, by: string) => void;
  saveSubCategory: (sub: SubCategory, by: string) => void;
  deleteSubCategory: (id: string, by: string) => void;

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

/** Orders and tickets are made together, so they point at each other. */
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
  const [now, setNow] = useState(START);
  const clock = useRef(START);
  const [partners, setPartners] = useState(initialPartners);
  const [stores, setStores] = useState(initialStores);
  const [staff, setStaff] = useState(initialStaff);
  const [roles, setRoles] = useState(defaultRoles);
  const [orders, setOrders] = useState(() => seed().orders);
  const [tickets, setTickets] = useState(() => seed().tickets);
  const [inventory, setInventory] = useState(seedInventory);
  const [products, setProducts] = useState(initialProducts);
  const [plainCategories, setCategories] = useState<Category[]>(initialCategories);
  const [subCategories, setSubCategories] = useState(seedSubCategories);
  const categories = useMemo(() => plainCategories.map((c) => ({ ...c, subcategories: subCategories.filter((s) => s.categoryIds.includes(c.id)).map((s) => s.name) })), [plainCategories, subCategories]);
  const [customers, setCustomers] = useState(initialCustomers);
  const [activity, setActivity] = useState(initialActivity);
  const [settings, setSettings] = useState(initialSettings);
  // Kept the same between renders, so code that loads settings when it changes runs only once
  const replaceSettings = useCallback((change: Partial<PlatformSettings>) => setSettings((s) => ({ ...s, ...change })), []);
  const [offers, setOffers] = useState(initialOffers);
  const [payouts, setPayouts] = useState(seedPay);
  const seq = useRef(0);

  // Time moves on while the page is open, so waiting orders really get older.
  useEffect(() => {
    const opened = Date.now();
    const id = window.setInterval(() => {
      clock.current = START + (Date.now() - opened);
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
    const findOrder = (id: string | undefined) => orders.find((o) => o.id === id) ?? pastOrder(id);
    const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? id;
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
        const id = `ZK-${Math.max(...orders.map((o) => Number(o.id.slice(3)))) + 1}`;
        done = { ...fix, orderId: id };
        extra = [{ id, storeId: order.storeId, customerId: order.customerId, status: 'placed', placedAt: clock.current, lines: fix.lines, payment: { method: order.payment.method, state: 'free' }, replaces: { orderId: order.id, ticketId: fix.ticketId }, events: [{ label: 'Order placed', at: clock.current, by }] }];
        moveStock(order.storeId, fix.lines, -1);
      }
      const text = fixText(done);
      // An older order joins the list once something changes on it
      setOrders((list) => [...extra, ...(list.some((o) => o.id === order.id) ? list : [...list, order]).map((o) => (o.id === order.id ? settle({ ...o, fixes: upsertLast(o.fixes ?? [], done), events: [...o.events, { label: text, at: clock.current, by }] }) : o))]);
      changeTicket(done.ticketId, (t) => (t.status === 'new' ? { status: 'progress' } : {}), text, by);
      log(by, `${text} (${order.id})`, 'orders', order.storeId);
    };

    return {
      partners, stores, staff, roles, orders, inventory, products, categories, subCategories, customers, activity, settings, tickets, offers, payouts, findOrder,

      advanceOrder: (id, by) => {
        const order = orders.find((o) => o.id === id);
        const to = order && nextStatus(order.status);
        if (!order || !to) return;
        const rider = to === 'out_for_delivery' ? riders[Number(id.slice(-1)) % riders.length] : order.rider;
        setOrders((list) => list.map((o): Order => (o.id === id ? {
          ...o, status: to, rider,
          payment: to === 'delivered' && o.payment.state === 'due' ? { ...o.payment, state: 'paid' } : o.payment,
          events: [...o.events, { label: statusInfo[to].event, at: clock.current, by: to === 'delivered' && rider ? rider : by }],
        } : o)));
      },
      cancelOrder: (id, reason, by) => {
        const order = orders.find((o) => o.id === id);
        if (!order) return;
        setOrders((list) => list.map((o): Order => (o.id === id ? {
          ...o, status: 'cancelled' as OrderStatus, cancelReason: reason,
          payment: o.payment.state === 'paid' ? { ...o.payment, state: 'refund-requested' } : o.payment,
          events: [...o.events, { label: `Cancelled: ${reason.toLowerCase()}`, at: clock.current, by }],
        } : o)));
        moveStock(order.storeId, order.lines, 1);
        // The shopper still has the problem, so the item and the ticket open again
        if (order.replaces) {
          const { orderId, ticketId } = order.replaces;
          const label = `Replacement ${id} was cancelled`;
          setOrders((list) => list.map((o) => (o.id === orderId ? settle({ ...o, fixes: o.fixes?.map((f): Fix => (f.orderId === id ? { ...f, state: 'declined' } : f)), events: [...o.events, { label, at: clock.current, by }] }) : o)));
          changeTicket(ticketId, (t) => (t.status === 'solved' ? { status: 'progress', reopened: true, solvedAt: undefined } : {}), label, by);
        }
        log(by, `Cancelled ${id}: ${reason.toLowerCase()}`, 'orders', order.storeId);
      },
      giveBack: (orderId, what, by, waits) => {
        const order = findOrder(orderId);
        if (!order) return;
        seq.current += 1;
        saveFix(order, { ...what, items: valueOf(what.lines, products), id: `fix-new-${seq.current}`, state: waits ? 'waiting' : 'done', askedBy: by, askedAt: clock.current }, by);
      },
      decideFix: (orderId, fixId, yes, by, reason) => {
        const order = orders.find((o) => o.id === orderId);
        const fix = order?.fixes?.find((f) => f.id === fixId);
        if (order && fix) saveFix(order, { ...fix, state: yes ? 'done' : 'declined', decidedBy: by, decidedAt: clock.current, reason }, by);
      },
      restoreOrder: (order) => setOrders((list) => list.map((o) => (o.id === order.id ? order : o))),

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
        if (order) setOrders((list) => list.map((o) => (o.id === order ? settle(o) : o)));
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

      setStock: (storeId, sku, stock, { by, text }) => {
        setInventory((inv) => ({ ...inv, [storeId]: { ...inv[storeId], [sku]: { ...inv[storeId][sku], stock: Math.max(0, stock) } } }));
        log(by, text, 'inventory', storeId);
      },
      setReorderAt: (storeId, sku, reorderAt) => setInventory((inv) => ({ ...inv, [storeId]: { ...inv[storeId], [sku]: { ...inv[storeId][sku], reorderAt } } })),
      setHidden: (storeId, skus, hidden, by) => {
        setInventory((inv) => {
          const shelf = { ...inv[storeId] };
          skus.forEach((s) => { shelf[s] = { ...shelf[s], hidden }; });
          return { ...inv, [storeId]: shelf };
        });
        const first = products.find((p) => p.id === skus[0]?.split('/')[0])?.name ?? 'an item';
        log(by, `${hidden ? 'Hid' : 'Showed'} ${skus.length > 1 ? `${skus.length} items` : first} ${hidden ? 'from' : 'to'} shoppers`, 'inventory', storeId);
      },

      setStoreStatus: (id, status, by, reason) => {
        const was = stores.find((s) => s.id === id)?.status;
        setStores((list) => list.map((s) => (s.id === id ? { ...s, status, pauseReason: status === 'paused' ? reason : undefined, before: status === 'closed' ? s.status : undefined } : s)));
        // Opening a store means its owner is on board
        const owner = stores.find((s) => s.id === id)?.partnerId;
        if (status === 'open') setPartners((list) => list.map((p) => (p.id === owner && p.status === 'invited' ? { ...p, status: 'active' } : p)));
        const did = status === 'closed' ? `Archived the store ${storeName(id)}` : was === 'closed' ? `Brought back the store ${storeName(id)}`
          : status === 'paused' ? `Made ${storeName(id)} inactive: ${(reason ?? 'no reason given').toLowerCase()}` : `Made ${storeName(id)} active`;
        log(by, did, 'stores', id);
      },
      saveStore: (store, by) => {
        const isNew = !stores.some((s) => s.id === store.id);
        setStores((list) => (isNew ? [...list, store] : upsert(list, store)));
        if (isNew) {
          setInventory((inv) => ({ ...inv, [store.id]: Object.fromEntries(products.flatMap((p) => p.packs.map((k) => [`${p.id}/${k.id}`, { stock: 0, reorderAt: 5, hidden: false }]))) }));
        }
        log(by, isNew ? `Created the store ${store.name}` : `Updated details of ${store.name}`, 'stores', store.id);
      },

      savePartner: (partner, by) => {
        const old = partners.find((p) => p.id === partner.id);
        // Their login keeps the same name, email and phone
        if (old) setStaff((list) => list.map((s) => (s.roleId === 'store-owner' && s.email === old.email ? { ...s, name: partner.owner, email: partner.email, phone: partner.phone } : s)));
        setPartners((list) => upsert(list, partner));
        log(by, old ? `Updated owner details of ${partner.name}` : `Added the business ${partner.name}`, 'stores');
      },

      saveProduct: (product, by) => {
        const isNew = !products.some((p) => p.id === product.id);
        setProducts((list) => (isNew ? [product, ...list] : upsert(list, product)));
        // Every store gets an empty shelf for a new pack size
        setInventory((inv) => Object.fromEntries(Object.entries(inv).map(([storeId, shelf]) => [storeId, {
          ...Object.fromEntries(product.packs.map((k) => [`${product.id}/${k.id}`, { stock: 0, reorderAt: 5, hidden: false }])), ...shelf,
        }])));
        log(by, `${isNew ? 'Added' : 'Updated'} ${product.name}`, 'products');
      },
      setProductStatus: (ids, status, by) => {
        setProducts((list) => list.map((p) => (ids.includes(p.id) ? { ...p, status } : p)));
        const what = ids.length > 1 ? `${ids.length} products` : products.find((p) => p.id === ids[0])?.name ?? 'a product';
        log(by, `${{ live: 'Put on sale', draft: 'Moved to draft', archived: 'Archived' }[status]}: ${what}`, 'products');
      },
      saveCategory: (category, by) => {
        const isNew = !categories.some((c) => c.id === category.id);
        setCategories((list) => (isNew ? [...list, category] : upsert(list, category)));
        log(by, `${isNew ? 'Added' : 'Updated'} the category ${category.name}`, 'products');
      },
      moveCategory: (id, step) => setCategories((list) => {
        const i = list.findIndex((c) => c.id === id);
        const j = i + step;
        if (i < 0 || j < 0 || j >= list.length) return list;
        const next = [...list];
        [next[i], next[j]] = [next[j], next[i]];
        return next;
      }),
      deleteCategory: (id, by) => {
        log(by, `Deleted the category ${categories.find((c) => c.id === id)?.name ?? id}`, 'products');
        setCategories((list) => list.filter((c) => c.id !== id));
      },
      saveSubCategory: (sub, by) => {
        const before = subCategories.find((s) => s.id === sub.id);
        setSubCategories((list) => upsert(list, sub));
        // Products follow when the name changes
        if (before && before.name !== sub.name) setProducts((list) => list.map((p) => (p.subcategory === before.name && before.categoryIds.includes(p.categoryId) ? { ...p, subcategory: sub.name } : p)));
        log(by, `${before ? 'Updated' : 'Added'} the sub-category ${sub.name}`, 'products');
      },
      deleteSubCategory: (id, by) => {
        log(by, `Deleted the sub-category ${subCategories.find((s) => s.id === id)?.name ?? id}`, 'products');
        setSubCategories((list) => list.filter((s) => s.id !== id));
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
      replaceSettings,
    };
  }, [partners, stores, staff, roles, orders, inventory, products, categories, subCategories, customers, activity, settings, tickets, offers, payouts, log, replaceSettings]);

  return <AdminDataCtx.Provider value={value}><NowCtx.Provider value={now}>{children}</NowCtx.Provider></AdminDataCtx.Provider>;
}
