import type { Coupon, Product } from '@/zapkart';

/* ------------------------------------------------------------------ Stores */

/** open: taking orders · paused: stopped for a while · closed: outside hours · setup: not live yet. */
export type PartnerStatus = 'active' | 'invited';

/** A business that sells through ZapKart. It owns one or more stores. */
export interface Partner {
  /** Short name, "fresh-basket". */
  id: string;
  /** The id in the database (API). */
  dbId?: number;
  /** The owner's admin login. none: not made yet (sample businesses). */
  login?: 'none' | 'invited' | 'active' | 'off';
  /** Business name. */
  name: string;
  /** "Sole owner", "Private limited". */
  kind: string;
  owner: string;
  /** Their login is sent here. */
  email: string;
  phone: string;
  gst: string;
  pan: string;
  /** Food licence number and the day it ends, "2027-06-30". */
  fssai: string;
  fssaiTill: string;
  /** From the API, account is only the last 4 digits: the full number never leaves the server. */
  bank: { holder: string; account: string; ifsc: string };
  /** File names of the papers they gave. */
  files: { gst?: string; pan?: string; fssai?: string; cheque?: string };
  joined: string;
  status: PartnerStatus;
  /** Percent ZapKart keeps. Without it, the rate in Settings counts. */
  commission?: number;
}

/** 'closed' is an archived store. */
export type StoreStatus = 'open' | 'paused' | 'closed' | 'setup';

export interface StoreAddress {
  /** Shop number, floor and building. */
  building: string;
  street: string;
  area: string;
  landmark?: string;
  pin: string;
  city: string;
  state: string;
}

export interface StoreRecord {
  /** Short name, "indiranagar". */
  id: string;
  /** The id in the database (API). */
  dbId?: number;
  /** The business that owns it. */
  partnerId: string;
  /** Area name: "Indiranagar". */
  name: string;
  address: StoreAddress;
  pincodes: string[];
  phone: string;
  opensAt: string;
  closesAt: string;
  radiusKm: number;
  etaMinutes: number;
  status: StoreStatus;
  pauseReason?: string;
  /** What it was before it was archived. */
  before?: StoreStatus;
  premises?: 'owned' | 'rented';
  /** File name of the rent agreement or ownership paper. */
  proof?: string;
}

/* ------------------------------------------------------------------- Staff */

export type StaffStatus = 'active' | 'invited' | 'off';

export interface Staff {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Own photo. Without one, the illustrated portrait shows. */
  photo?: string;
  roleId: string;
  /** Empty for roles that work across every store. */
  storeIds: string[];
  status: StaffStatus;
  onShift?: boolean;
  lastSeen: string;
}

/* ------------------------------------------------------------------ Orders */

export type OrderStatus = 'placed' | 'accepted' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
export type PaymentState = 'paid' | 'due' | 'refund-requested' | 'part-refunded' | 'refunded' | 'free';

export interface OrderLine {
  productId: string;
  packId: string;
  quantity: number;
  /** Price of one when it was ordered. Later price changes never touch old orders. */
  price?: number;
  /** Name and size as they were when ordered (orders from the API). */
  name?: string;
  packLabel?: string;
  image?: string;
  /** The size's id in the database (orders and tickets from the API). Refunds send it. */
  dbPackId?: number;
}

/** Kept on the order as it was. Later changes to the offer never touch it. */
export interface OrderCoupon {
  code: string;
  off: number;
  /** It paid for the delivery, not for items. */
  delivery?: boolean;
  /** "productId/packId" of the items it applied to. Empty means all of them. */
  on?: string[];
}

/**
 * Something given back on an order: money, or the item again. Every refund and replacement lives here,
 * whether it started on the order or on a support ticket.
 */
export interface Fix {
  id: string;
  kind: 'refund' | 'replacement';
  /** The items it covers. One item is never refunded and replaced. */
  lines: OrderLine[];
  /** Everything that was left on the order, with delivery and handling. */
  whole?: boolean;
  /** What it is worth. Counts towards the limit. A refund is what the shopper paid, after the coupon. */
  amount: number;
  /** Full price of those items, before any coupon. Payouts use this one. */
  items?: number;
  /** waiting: an admin has to approve it. */
  state: 'waiting' | 'done' | 'declined';
  askedBy: string;
  askedAt: number;
  decidedBy?: string;
  decidedAt?: number;
  reason?: string;
  ticketId?: string;
  /** The free order that brings the replacement. */
  orderId?: string;
}

export interface OrderEvent {
  label: string;
  at: number;
  by: string;
}

export interface Order {
  id: string;
  /** Set on orders from the API (the number without "ZK-"). Orders without it are sample data. */
  dbId?: number;
  storeId: string;
  customerId: string;
  status: OrderStatus;
  placedAt: number;
  lines: OrderLine[];
  payment: { method: 'UPI' | 'Card' | 'Netbanking' | 'Cash on delivery'; state: PaymentState };
  events: OrderEvent[];
  /** When each step happened (orders from the API). */
  times?: Partial<Record<OrderStatus, number>>;
  /** Where it goes, as the shopper gave it at checkout (orders from the API). */
  address?: { line: string; receiver: string; phone: string };
  /** The bill as it was when the order was placed (orders from the API). Sample orders work it out. */
  bill?: { items: number; delivery: number; handling: number; coupon: number; total: number };
  rider?: string;
  note?: string;
  cancelReason?: string;
  coupon?: OrderCoupon;
  fixes?: Fix[];
  /** Set on a free replacement: the order it makes up for. Not a sale. */
  replaces?: { orderId: string; ticketId?: string };
}

/* ----------------------------------------------------------------- Support */

export type TicketStatus = 'new' | 'progress' | 'waiting' | 'solved';
export type ProblemType = 'missing' | 'wrong' | 'damaged' | 'late' | 'payment' | 'other';

export interface TicketMessage {
  id: string;
  /** note: only the team sees it. */
  from: 'shopper' | 'team' | 'note';
  by: string;
  text: string;
  photos?: string[];
  at: number;
  /** A private note that asks the store something. */
  toStore?: boolean;
}

export interface Ticket {
  id: string;
  customerId: string;
  orderId?: string;
  storeId?: string;
  problem: ProblemType;
  /** Affected items. */
  lines: OrderLine[];
  wants?: 'refund' | 'replacement';
  /** Where the shopper wants a cash order's refund to go. */
  upi?: string;
  status: TicketStatus;
  assignedTo?: string;
  /** The assigned person's name, from the server. */
  assignedName?: string;
  createdAt: number;
  /** Which reply target counts: where the order was when the problem came in. */
  speed: 'moving' | 'delivered' | 'other';
  /** When the shopper last wrote without an answer. The reply clock runs from here. */
  waitingSince?: number;
  /** The first message is what the shopper told us. */
  messages: TicketMessage[];
  events: OrderEvent[];
  byPhone?: boolean;
  store?: 'asked' | 'answered';
  reopened?: boolean;
  solvedAt?: number;
}

/* --------------------------------------------------------------- Inventory */

export interface StockRecord {
  /** The pack's id in the database (API). */
  packId?: number;
  stock: number;
  /** Refill when stock is at or below this. */
  reorderAt: number;
  /** Staff stopped selling it at this store. */
  hidden: boolean;
}

/** storeId → "productId/packId" → stock. */
export type Inventory = Record<string, Record<string, StockRecord>>;
export type StockLevelName = 'ok' | 'low' | 'out' | 'hidden';

/* --------------------------------------------------------------- Catalogue */

/** A smaller group inside one or more categories. Same shape as the backend: the link lives here. */
export interface SubCategory {
  id: string;
  name: string;
  image: string;
  categoryIds: string[];
}

/** A size as the admin holds it. `dbId` is the database id (the API's packId); new sizes have none yet. */
export type CatalogPack = Product['packs'][number] & { dbId?: number };

export interface CatalogProduct extends Omit<Product, 'packs'> {
  packs: CatalogPack[];
  /** live: on sale · draft: not shown to customers yet · archived: removed from every store. */
  status: 'live' | 'draft' | 'archived';
}

/* --------------------------------------------------------------- Customers */

export interface Customer {
  id: string;
  name: string;
  /** Own photo. Without one, the illustrated portrait shows. */
  photo?: string;
  phone: string;
  email: string;
  address: string;
  area: string;
  /** "Dec 2026" */
  joined: string;
  /** Set for people from the shopper list. Missing for someone only known from an order or a ticket. */
  joinedAt?: number;
  totals?: { orders: number; spent: number };
  blocked?: boolean;
}

/* ---------------------------------------------------------------- Activity */

export type ActivityArea = 'orders' | 'inventory' | 'products' | 'stores' | 'staff' | 'settings' | 'support' | 'offers' | 'payouts';

export interface Activity {
  id: string;
  who: string;
  text: string;
  area: ActivityArea;
  storeId?: string;
  at: number;
}

export interface PlatformSettings {
  freeDeliveryFrom: number;
  deliveryFee: number;
  handlingFee: number;
  minimumOrder: number;
  packWithin: number;
  deliverWithin: number;
  cashOnDelivery: boolean;
  autoPause: boolean;
  alertLate: boolean;
  alertStock: boolean;
  alertRefund: boolean;
  dailyEmail: boolean;
  /** Minutes to answer, by where the order is. The last one is in hours. */
  replyMoving: number;
  replyDelivered: number;
  replyOther: number;
  /** Refunds and replacements on one order above this need an admin. */
  refundLimit: number;
  /** Percent ZapKart keeps from each sale, unless an owner has their own rate. */
  commission: number;
}

/* ------------------------------------------------------------------ Offers */

/** A coupon code. Same shape as on the website. */
export interface Offer extends Coupon {
  /** The database id, as text. */
  id: string;
  /** Orders that used it and were not cancelled, from the API. Money in rupees. */
  stats?: { orders: number; given: number; sales: number };
  /** An order used it once (cancelled ones count): only its end and limits can change, and it can't be deleted. */
  locked?: boolean;
}
export type OfferStatus = 'live' | 'scheduled' | 'paused' | 'ended';

/* ----------------------------------------------------------------- Payouts */

export interface Adjustment {
  id: string;
  /** Below zero takes money off. */
  amount: number;
  reason: string;
  by: string;
  at: number;
}

/** Numbers of one store in one week. */
export interface PayoutStore {
  storeId: string;
  orders: number;
  sold: number;
  refunds: number;
  commission: number;
  amount: number;
}

export interface PayoutOrder {
  id: string;
  storeId: string;
  deliveredAt: number;
  items: number;
}
export interface PayoutRefund {
  orderId: string;
  storeId: string;
  at: number;
  items: number;
  /** The order was in an earlier week that was paid already. */
  late?: boolean;
}

export interface PayoutTotals {
  rate: number;
  stores: PayoutStore[];
  sold: number;
  refunds: number;
  commission: number;
  /** All adjustments together. */
  adjusted: number;
  /** Moved here from a week that ended below zero. Zero or less. */
  carried: number;
  amount: number;
  orders: PayoutOrder[];
  refundList: PayoutRefund[];
}

/** What people decide about a payout. The numbers are counted from the orders, until it is paid. */
export interface PayoutRecord {
  id: string;
  partnerId: string;
  /** Monday, at midnight. */
  week: number;
  adjustments: Adjustment[];
  hold?: { reason: string; by: string; at: number };
  /** `totals` is frozen: a paid payout never changes. */
  paid?: { on: string; ref: string; by: string; at: number; totals?: PayoutTotals };
  events: OrderEvent[];
}
