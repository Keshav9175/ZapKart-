import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Model } from 'mongoose';
import { canSeeStore, storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import type { Env } from '../config/env.js';
import { MYSQL } from '../database/mysql.provider.js';
import { SettingsService } from '../settings/settings.service.js';
import { showNumber, showTicket } from '../orders/orders.schemas.js';
import {
  itemProblems,
  type AdminMessage, type AdminNewTicket, type AdminTicket, type NewTicket, type Problem, type ShopperMessage, type ShopperTicket, type TicketListQuery, type TicketStatus,
} from './support.schemas.js';
import { TicketThread, type ThreadEvent, type ThreadItem, type ThreadMessage } from './ticket-thread.schema.js';

type Db = Knex | Knex.Transaction;
type Speed = 'moving' | 'delivered' | 'other';

export interface TicketRow {
  id: number; customer_id: number; order_id: number | null; store_id: number | null; problem: Problem; wants: 'refund' | 'replacement' | null; upi: string | null;
  status: TicketStatus; assigned_to: number | null; speed: Speed; waiting_since: Date | null; by_phone: number; store_question: 'asked' | 'answered' | null;
  reopened: number; solved_at: Date | null; created_at: Date; store_slug: string | null; store_name: string | null; assigned_name: string | null;
}
interface ThreadDoc { ticketId: number; items: ThreadItem[]; messages: ThreadMessage[]; events: ThreadEvent[] }
interface Who { id: number | null; name: string }
interface PackInfo { productId: string; name: string; pack: string }
type Packs = Map<number, PackInfo>;

/** A shopper may have this many open tickets at once. */
const MAX_OPEN = 10;
/** Messages in one ticket, so one conversation can't grow without end. */
const MAX_MESSAGES = 200;

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);
const nameOf = (c?: { first_name: string | null; last_name: string | null }) => [c?.first_name, c?.last_name].filter(Boolean).join(' ') || 'Shopper';
const firstName = (name: string) => name.split(' ')[0];
/** Where the order was when the problem came in decides how fast we answer. */
const speedOf = (status?: string): Speed => (!status || status === 'cancelled' ? 'other' : status === 'delivered' ? 'delivered' : 'moving');

/**
 * Support tickets. The ticket row (MySQL) holds what the queue sorts and filters by: status, store, person, reply clock.
 * The conversation (MongoDB ticket_threads) holds messages, photos and history. Each change updates the row
 * with ONE conditional statement first, then adds to the thread.
 */
@Injectable()
export class TicketsService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectModel(TicketThread.name) private readonly threads: Model<TicketThread>,
    private readonly activity: ActivityService,
    private readonly config: ConfigService<Env, true>,
    private readonly settings: SettingsService,
  ) {}

  /** "5 minutes", "1 hour", "4 hours": the promise for each speed, from settings. */
  private async replyWords(): Promise<Record<Speed, string>> {
    const t = (await this.settings.get()).replyTargets;
    const words = (min: number) => (min % 60 === 0 ? `${min / 60} hour${min === 60 ? '' : 's'}` : `${min} minute${min === 1 ? '' : 's'}`);
    return { moving: words(t.moving), delivered: words(t.delivered), other: words(t.other) };
  }

  /* ================================================================ reading */

  private baseQuery(db: Db = this.db) {
    return db('tickets as t').leftJoin('stores as s', 's.id', 't.store_id').leftJoin('staff as a', 'a.id', 't.assigned_to')
      .select<TicketRow[]>('t.*', 's.slug as store_slug', 's.name as store_name', 'a.name as assigned_name');
  }

  private async threadsOf(ids: number[]): Promise<Map<number, ThreadDoc>> {
    const docs = ids.length ? await this.threads.find({ ticketId: { $in: ids } }).lean<ThreadDoc[]>() : [];
    return new Map(docs.map((d) => [d.ticketId, d]));
  }

  /** Product slug, name and size label of the affected items, so screens can match them to the order's lines. */
  private async packsOf(threads: Iterable<ThreadDoc>): Promise<Packs> {
    const ids = [...new Set([...threads].flatMap((t) => t.items.map((i) => i.packId)))];
    const rows = ids.length
      ? await this.db('product_packs as k').join('products as p', 'p.id', 'k.product_id').whereIn('k.id', ids)
        .select<{ id: number; slug: string; name: string; label: string }[]>('k.id', 'p.slug', 'p.name', 'k.label')
      : [];
    return new Map(rows.map((r) => [Number(r.id), { productId: r.slug, name: r.name, pack: r.label }]));
  }

  private itemsOut(thread: ThreadDoc | undefined, packs: Packs) {
    return (thread?.items ?? []).map((i) => ({ packId: i.packId, quantity: i.quantity, ...(packs.get(i.packId) ?? { productId: '', name: i.name, pack: '' }) }));
  }

  private toShopper(t: TicketRow, thread: ThreadDoc | undefined, reply: Record<Speed, string>, packs: Packs): ShopperTicket {
    return {
      id: showTicket(Number(t.id)), orderId: t.order_id ? showNumber(Number(t.order_id)) : null, problem: t.problem, status: t.status,
      items: this.itemsOut(thread, packs), wants: t.wants, upi: t.upi, speed: t.speed,
      replyIn: reply[t.speed], createdAt: iso(t.created_at)!,
      // Private notes never leave the team
      messages: (thread?.messages ?? []).filter((m) => m.from !== 'note').map((m) => ({
        id: String(m._id), from: m.from as 'shopper' | 'team', byName: m.from === 'team' ? firstName(m.byName) : m.byName, text: m.text, photos: m.photos, at: iso(m.at)!,
      })),
    };
  }

  private async toAdmin(rows: TicketRow[]): Promise<AdminTicket[]> {
    if (!rows.length) return [];
    const [threads, customers] = await Promise.all([
      this.threadsOf(rows.map((r) => Number(r.id))),
      this.db('customers').whereIn('id', [...new Set(rows.map((r) => r.customer_id))])
        .select<{ id: number; first_name: string | null; last_name: string | null; phone: string | null; email: string | null }[]>('id', 'first_name', 'last_name', 'phone', 'email'),
    ]);
    const packs = await this.packsOf(threads.values());
    return rows.map((t) => {
      const thread = threads.get(Number(t.id));
      const c = customers.find((x) => Number(x.id) === Number(t.customer_id));
      return {
        id: showTicket(Number(t.id)),
        customer: { id: Number(t.customer_id), name: nameOf(c), phone: c?.phone ?? null, email: c?.email ?? null },
        orderId: t.order_id ? showNumber(Number(t.order_id)) : null,
        store: t.store_slug ? { id: t.store_slug, name: `ZapKart ${t.store_name}` } : null,
        problem: t.problem, status: t.status,
        items: this.itemsOut(thread, packs),
        wants: t.wants, upi: t.upi, assignedTo: t.assigned_to === null ? null : Number(t.assigned_to), assignedName: t.assigned_name, speed: t.speed,
        waitingSince: iso(t.waiting_since), byPhone: !!t.by_phone, storeQuestion: t.store_question, reopened: !!t.reopened,
        createdAt: iso(t.created_at)!, solvedAt: iso(t.solved_at),
        messages: (thread?.messages ?? []).map((m) => ({ id: String(m._id), from: m.from, byId: m.byId, byName: m.byName, text: m.text, photos: m.photos, toStore: m.toStore, at: iso(m.at)! })),
        events: (thread?.events ?? []).map((e) => ({ label: e.label, at: iso(e.at)!, by: e.byName })),
      };
    });
  }

  /** The shopper's last 50 tickets, newest first. */
  async listMine(customerId: number): Promise<ShopperTicket[]> {
    const rows = await this.baseQuery().where('t.customer_id', customerId).orderBy('t.id', 'desc').limit(50);
    const [threads, reply] = await Promise.all([this.threadsOf(rows.map((r) => Number(r.id))), this.replyWords()]);
    const packs = await this.packsOf(threads.values());
    return rows.map((r) => this.toShopper(r, threads.get(Number(r.id)), reply, packs));
  }

  async getMine(customerId: number, id: number): Promise<ShopperTicket> {
    const row = await this.baseQuery().where({ 't.id': id, 't.customer_id': customerId }).first();
    if (!row) throw new NotFoundException({ code: 'NO_TICKET', message: 'We can’t find this request.' });
    const thread = (await this.threadsOf([id])).get(id);
    return this.toShopper(row, thread, await this.replyWords(), await this.packsOf(thread ? [thread] : []));
  }

  /** Tickets without a store (account questions) are for people who see every store. */
  private mayView(viewer: StaffPrincipal, t: { store_id: number | null }) {
    return t.store_id ? canSeeStore(viewer, Number(t.store_id)) : viewer.role.scope === 'all';
  }

  /** The row, if this person may see it. Someone else's store looks the same as a missing ticket. */
  async row(viewer: StaffPrincipal, id: number, db: Db = this.db): Promise<TicketRow> {
    const row = await this.baseQuery(db).where('t.id', id).first();
    if (!row || !this.mayView(viewer, row)) throw new NotFoundException({ code: 'NO_TICKET', message: 'We can’t find this ticket.' });
    return row;
  }

  /** Open tickets, and the ones solved in the last N days, for the stores this person may see. */
  async adminList(viewer: StaffPrincipal, query: TicketListQuery): Promise<AdminTicket[]> {
    const since = new Date(Date.now() - query.days * 86_400_000);
    const limit = storeLimit(viewer);
    if (limit && !limit.length) return [];
    const rows = await this.baseQuery()
      .where((w) => w.whereNot('t.status', 'solved').orWhere('t.solved_at', '>=', since))
      .modify((q) => { if (limit) q.whereIn('t.store_id', limit); })
      .orderBy('t.id', 'desc').limit(500);
    return this.toAdmin(rows);
  }

  /** People who can answer shoppers (active, with tickets.reply), and the stores they work at. For "Assign". */
  async helpers(viewer: StaffPrincipal) {
    const rows = await this.db('staff as s').join('roles as r', 'r.id', 's.role_id').join('role_permissions as p', 'p.role_id', 'r.id')
      .where({ 's.status': 'active', 'p.permission': 'tickets.reply' }).orderBy('s.name').select<{ id: number; name: string; scope: 'all' | 'store' }[]>('s.id', 's.name', 'r.scope');
    const stores = await this.db('staff_stores as ss').join('stores as st', 'st.id', 'ss.store_id').whereIn('ss.staff_id', rows.map((r) => r.id))
      .select<{ staff_id: number; store_id: number; slug: string }[]>('ss.staff_id', 'ss.store_id', 'st.slug');
    const list = [];
    for (const r of rows) {
      const theirs = stores.filter((x) => Number(x.staff_id) === Number(r.id));
      // Store people only show to someone who can see one of their stores
      if (r.scope === 'store' && viewer.role.scope !== 'all' && !theirs.some((x) => viewer.storeIds.includes(Number(x.store_id)))) continue;
      list.push({ id: Number(r.id), name: r.name, storeIds: r.scope === 'all' ? null : theirs.map((x) => x.slug) });
    }
    return list;
  }

  async adminGet(viewer: StaffPrincipal, id: number): Promise<AdminTicket> {
    return (await this.toAdmin([await this.row(viewer, id)]))[0];
  }

  /* ================================================================ making */

  /** Every photo must be one we stored for tickets: nobody can show a picture from another website. */
  private checkPhotos(photos: string[]) {
    const base = `${this.config.get('PUBLIC_API_URL', { infer: true })}/uploads/tickets/`;
    const bad = photos.find((p) => !p.startsWith(base) || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(p.slice(base.length)));
    if (bad) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'photos', message: 'Upload the photos again.' });
  }

  /** The affected items, checked against what the order really had. */
  private async itemsOf(orderId: number, wanted: { packId: number; quantity: number }[]): Promise<ThreadItem[]> {
    const bought = await this.db('order_items').where({ order_id: orderId }).select<{ pack_id: number; name: string; pack_label: string; quantity: number }[]>('pack_id', 'name', 'pack_label', 'quantity');
    const merged = new Map<number, number>();
    for (const w of wanted) merged.set(w.packId, (merged.get(w.packId) ?? 0) + w.quantity);
    return [...merged].map(([packId, quantity]) => {
      const rows = bought.filter((b) => Number(b.pack_id) === packId);
      const had = rows.reduce((n, b) => n + b.quantity, 0);
      if (!rows.length) throw new BadRequestException({ code: 'NOT_IN_ORDER', field: 'items', message: 'One of these items is not in this order.' });
      if (quantity > had) throw new BadRequestException({ code: 'TOO_MANY', field: 'items', message: `The order had only ${had} of ${rows[0].name}.` });
      return { packId, name: `${rows[0].name}, ${rows[0].pack_label}`, quantity };
    });
  }

  /**
   * Makes a ticket and its thread. `phone`: the team made it while the shopper was on the phone,
   * so it is already theirs and in progress.
   */
  private async make(customerId: number, body: NewTicket | AdminNewTicket, phone?: StaffPrincipal): Promise<number> {
    const aboutItems = itemProblems.includes(body.problem);
    if ((aboutItems || body.problem === 'late') && !body.orderId) throw new BadRequestException({ code: 'NO_ORDER', field: 'orderId', message: 'Choose the order this is about.' });
    this.checkPhotos(body.photos);

    let order: { id: number; status: string; store_id: number; payment_state: string } | undefined;
    if (body.orderId) {
      order = await this.db('orders').where({ id: body.orderId, customer_id: customerId }).whereNotIn('payment_state', ['pending', 'failed'])
        .first<typeof order>('id', 'status', 'store_id', 'payment_state');
      if (!order) throw new NotFoundException({ code: 'NO_ORDER', field: 'orderId', message: 'We can’t find this order.' });
      if (phone && !canSeeStore(phone, Number(order.store_id))) throw new NotFoundException({ code: 'NO_ORDER', field: 'orderId', message: 'We can’t find this order.' });
    }
    const items = aboutItems && order ? await this.itemsOf(Number(order.id), body.items) : [];

    // One open ticket per problem and order: everything about it stays in one place
    const same = await this.db('tickets').where({ customer_id: customerId, problem: body.problem }).whereNot('status', 'solved')
      .modify((q) => (order ? q.where('order_id', order.id) : q.whereNull('order_id'))).first<{ id: number } | undefined>('id');
    if (same) throw new ConflictException({ code: 'TICKET_OPEN', ticketId: showTicket(Number(same.id)), message: `${showTicket(Number(same.id))} is already open for this problem. Add to it there.` });
    if (!phone) {
      const open = await this.db('tickets').where({ customer_id: customerId }).whereNot('status', 'solved').count<{ n: number }[]>('id as n');
      if (Number(open[0].n) >= MAX_OPEN) throw new ConflictException({ code: 'TOO_MANY_TICKETS', message: 'You have many open requests. We’ll answer those first.' });
    }

    const customer = await this.db('customers').where({ id: customerId }).whereNull('deleted_at').first<{ first_name: string | null; last_name: string | null } | undefined>('first_name', 'last_name');
    if (!customer) throw new NotFoundException({ code: 'NO_CUSTOMER', field: 'customerId', message: 'We can’t find this shopper.' });
    const now = new Date();
    const [id] = await this.db('tickets').insert({
      customer_id: customerId, order_id: order?.id ?? null, store_id: order?.store_id ?? null, problem: body.problem,
      wants: aboutItems ? (body.wants ?? 'refund') : null, upi: body.upi ?? null,
      status: phone ? 'progress' : 'new', assigned_to: phone?.id ?? null, speed: speedOf(order?.status), waiting_since: now, by_phone: !!phone,
      created_at: now,
    });
    const shopper = nameOf(customer);
    try {
      await this.threads.create({
        ticketId: Number(id), items,
        messages: [{ from: 'shopper', byId: customerId, byName: shopper, text: body.text, photos: body.photos, toStore: false, at: now }],
        events: [phone ? { label: 'Ticket made from a phone call', at: now, byId: phone.id, byName: phone.name } : { label: 'Ticket sent', at: now, byId: null, byName: shopper }],
      });
    } catch (error) {
      // Without its conversation the ticket would be empty: take the row back
      await this.db('tickets').where({ id }).delete();
      throw error;
    }
    if (phone) await this.activity.log({ by: phone, area: 'support', text: `Made the ticket ${showTicket(Number(id))} for ${shopper}`, storeId: order?.store_id ?? null, target: { type: 'ticket', id: Number(id) } });
    return Number(id);
  }

  async create(customerId: number, body: NewTicket): Promise<ShopperTicket> {
    return this.getMine(customerId, await this.make(customerId, body));
  }

  async adminCreate(viewer: StaffPrincipal, body: AdminNewTicket): Promise<AdminTicket> {
    return this.adminGet(viewer, await this.make(body.customerId, body, viewer));
  }

  /* =============================================================== talking */

  private async push(ticketId: number, message?: Omit<ThreadMessage, '_id'>, event?: { label: string; by: Who }) {
    const at = new Date();
    await this.threads.updateOne({ ticketId }, {
      $push: {
        ...(message && { messages: message }),
        ...(event && { events: { label: event.label, at, byId: event.by.id, byName: event.by.name } }),
      },
    });
  }

  /** Adds a line to the ticket's history (refunds use it too). */
  async addEvent(ticketId: number, label: string, by: Who) {
    await this.push(ticketId, undefined, { label, by });
  }

  private async roomFor(ticketId: number) {
    const doc = await this.threads.findOne({ ticketId }, { n: { $size: '$messages' } }).lean<{ n: number }>();
    if ((doc?.n ?? 0) >= MAX_MESSAGES) throw new ConflictException({ code: 'TOO_MANY_MESSAGES', message: 'This conversation is full. Start a new request.' });
  }

  /** The shopper writes. A solved ticket opens again; the reply clock starts if it wasn't running. */
  async shopperMessage(customerId: number, id: number, body: ShopperMessage): Promise<ShopperTicket> {
    this.checkPhotos(body.photos);
    const row = await this.db('tickets').where({ id, customer_id: customerId }).first<{ status: TicketStatus } | undefined>('status');
    if (!row) throw new NotFoundException({ code: 'NO_TICKET', message: 'We can’t find this request.' });
    await this.roomFor(id);
    const now = new Date();
    const reopen = row.status === 'solved';
    await this.db('tickets').where({ id, customer_id: customerId }).update({
      status: this.db.raw("IF(status IN ('solved', 'waiting'), 'progress', status)"),
      waiting_since: this.db.raw('COALESCE(waiting_since, ?)', [now]),
      ...(reopen && { reopened: true, solved_at: null }),
    });
    const customer = await this.db('customers').where({ id: customerId }).first<{ first_name: string | null; last_name: string | null }>('first_name', 'last_name');
    const who = { id: customerId, name: nameOf(customer) };
    await this.push(id, { from: 'shopper', byId: who.id, byName: who.name, text: body.text, photos: body.photos, toStore: false, at: now }, reopen ? { label: 'Opened again by the shopper', by: who } : undefined);
    return this.getMine(customerId, id);
  }

  private need(viewer: StaffPrincipal, permission: 'tickets.reply' | 'tickets.note' | 'tickets.assign') {
    if (!viewer.permissions.has(permission)) throw new ForbiddenException({ code: 'NOT_ALLOWED', message: 'Your role can’t do this.', missing: [permission] });
  }

  private solvedAlready(): never {
    throw new ConflictException({ code: 'TICKET_SOLVED', message: 'This ticket is solved. Open it again first.' });
  }

  /**
   * The team writes: a reply to the shopper, a private note, or a question for the store.
   * Answering stops the reply clock and makes the ticket yours if nobody has it.
   * A note from the store's team (who can't reply to shoppers) answers the store question.
   */
  async message(viewer: StaffPrincipal, id: number, body: AdminMessage): Promise<AdminTicket> {
    this.need(viewer, body.kind === 'note' ? 'tickets.note' : 'tickets.reply');
    const t = await this.row(viewer, id);
    if (t.status === 'solved') this.solvedAlready();
    if (body.kind === 'store' && !t.store_id) throw new BadRequestException({ code: 'NO_STORE', message: 'This ticket has no store to ask.' });
    const photos = body.kind === 'reply' ? body.photos : [];
    this.checkPhotos(photos);
    await this.roomFor(id);

    const reply = body.kind === 'reply';
    const store = body.kind === 'store';
    const fromStore = body.kind === 'note' && !viewer.permissions.has('tickets.reply') && t.store_question === 'asked';
    const change: Record<string, unknown> = {};
    if (reply || store) {
      change.assigned_to = this.db.raw('COALESCE(assigned_to, ?)', [viewer.id]);
      change.status = body.waitForShopper && reply ? 'waiting' : store ? this.db.raw("IF(status = 'waiting', 'waiting', 'progress')") : 'progress';
    }
    if (reply) change.waiting_since = null;
    if (store) change.store_question = 'asked';
    if (fromStore) change.store_question = 'answered';
    if (Object.keys(change).length) {
      const changed = await this.db('tickets').where({ id }).whereNot('status', 'solved').update(change);
      if (!changed) this.solvedAlready();
    }
    const label = store ? 'Asked the store' : fromStore ? 'Store answered' : reply ? (body.waitForShopper ? 'Replied, waiting for shopper' : 'Replied') : undefined;
    await this.push(id, { from: reply ? 'team' : 'note', byId: viewer.id, byName: viewer.name, text: body.text, photos, toStore: store, at: new Date() }, label ? { label, by: viewer } : undefined);
    return this.adminGet(viewer, id);
  }

  async assign(viewer: StaffPrincipal, id: number, staffId: number | null): Promise<AdminTicket> {
    this.need(viewer, 'tickets.assign');
    const t = await this.row(viewer, id);
    if (t.status === 'solved') this.solvedAlready();
    let to: { id: number; name: string } | undefined;
    if (staffId !== null) {
      // Only someone who can answer shoppers, and who may see this ticket's store
      const person = await this.db('staff as s').join('roles as r', 'r.id', 's.role_id').join('role_permissions as p', 'p.role_id', 'r.id')
        .where({ 's.id': staffId, 's.status': 'active', 'p.permission': 'tickets.reply' }).first<{ id: number; name: string; scope: string } | undefined>('s.id', 's.name', 'r.scope');
      const store = person?.scope === 'store' && t.store_id ? await this.db('staff_stores').where({ staff_id: staffId, store_id: t.store_id }).first('store_id') : true;
      if (!person || !store || (person.scope === 'store' && !t.store_id)) throw new BadRequestException({ code: 'CANT_ASSIGN', field: 'staffId', message: 'Choose someone who can reply to shoppers.' });
      to = { id: Number(person.id), name: person.name };
    }
    await this.db('tickets').where({ id }).update({ assigned_to: to?.id ?? null, ...(to && { status: this.db.raw("IF(status = 'new', 'progress', status)") }) });
    await this.addEvent(id, to ? `Assigned to ${to.name}` : 'Nobody is assigned', viewer);
    await this.activity.log({ by: viewer, area: 'support', text: to ? `Assigned ${showTicket(id)} to ${to.name}` : `Took everyone off ${showTicket(id)}`, storeId: t.store_id, target: { type: 'ticket', id } });
    return this.adminGet(viewer, id);
  }

  /** A refund or replacement that waits for an admin has to be answered first. */
  async solve(viewer: StaffPrincipal, id: number): Promise<AdminTicket> {
    this.need(viewer, 'tickets.reply');
    const t = await this.row(viewer, id);
    const waiting = await this.db('refunds').where({ ticket_id: id, state: 'waiting' }).first('id');
    if (waiting) throw new ConflictException({ code: 'FIX_WAITING', message: 'An admin has to answer the refund request first.' });
    const changed = await this.db('tickets').where({ id }).whereNot('status', 'solved').update({ status: 'solved', solved_at: new Date(), waiting_since: null, store_question: null });
    if (!changed) throw new ConflictException({ code: 'TICKET_SOLVED', message: 'This ticket is already solved.' });
    await this.addEvent(id, 'Solved', viewer);
    await this.activity.log({ by: viewer, area: 'support', text: `Solved ${showTicket(id)}`, storeId: t.store_id, target: { type: 'ticket', id } });
    return this.adminGet(viewer, id);
  }

  async reopen(viewer: StaffPrincipal, id: number): Promise<AdminTicket> {
    this.need(viewer, 'tickets.reply');
    const t = await this.row(viewer, id);
    const changed = await this.db('tickets').where({ id, status: 'solved' }).update({ status: 'progress', solved_at: null, reopened: true });
    if (!changed) throw new ConflictException({ code: 'TICKET_OPEN', message: 'This ticket is already open.' });
    await this.addEvent(id, 'Opened again', viewer);
    await this.activity.log({ by: viewer, area: 'support', text: `Opened ${showTicket(id)} again`, storeId: t.store_id, target: { type: 'ticket', id } });
    return this.adminGet(viewer, id);
  }

  /** A refund or replacement was asked on this ticket: a new ticket counts as being worked on. */
  async working(ticketId: number, label: string, by: Who) {
    await this.db('tickets').where({ id: ticketId, status: 'new' }).update({ status: 'progress' });
    await this.addEvent(ticketId, label, by);
  }
}
