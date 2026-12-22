import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { AccessService, canSeeStore, type StaffPrincipal } from '../access/access.service.js';
import { addDays, dayStart, indiaDay } from '../common/india-time.js';
import { rupees } from '../common/money.js';
import type { Env } from '../config/env.js';
import { MYSQL } from '../database/mysql.provider.js';
import { MailService, type AlertMail } from '../mail/mail.service.js';
import { ReportsService } from '../reports/reports.service.js';
import { SettingsService } from '../settings/settings.service.js';

type Kind = 'late' | 'stock' | 'ticket' | 'refund' | 'daily';
/** One thing to tell. `ref` says which, so it is told only once. */
interface Fact { ref: string; storeId: number | null; text: string; link: string }
/** Who hears it: the first group with somebody in it. */
type Groups = ((p: StaffPrincipal) => boolean)[];

const HOUR = 3_600_000;
const MAX_LINES = 20;
/** After a failed email (Gmail down, or its daily limit reached) wait this long before the next try. */
const REST_MS = 10 * 60_000;
const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const manager = (p: StaffPrincipal) => p.role.slug === 'store-manager';
const owner = (p: StaffPrincipal) => p.role.slug === 'store-owner';
const superAdmin = (p: StaffPrincipal) => p.role.slug === 'super-admin';

/** Alert emails. Each person gets one email per kind of news, whatever number of stores or orders it is about. */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger('Alerts');
  private readonly admin: string;
  private restUntil = 0;

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly settings: SettingsService,
    private readonly access: AccessService,
    private readonly mail: MailService,
    private readonly reports: ReportsService,
    config: ConfigService<Env, true>,
  ) {
    this.admin = config.get('ADMIN_URL', { infer: true }).replace(/\/+$/, '');
  }

  async run(now = new Date()): Promise<void> {
    if (now.getTime() < this.restUntil) return;
    const { alerts, deliverWithin } = await this.settings.get();
    // A product that is back on the shelf may be told about again next time (also while the switch is off)
    await this.forgetRefilled();
    if (alerts.late && deliverWithin) await this.late(now, deliverWithin);
    if (alerts.stock) await this.stock(now);
    if (alerts.refund) await this.refunds(now);
    if (alerts.dailyEmail) await this.daily(now);
    await this.db('alerts_sent').whereNot('kind', 'stock').where('sent_at', '<', new Date(now.getTime() - 60 * 24 * HOUR)).del();
  }

  /* =============================================================== the news */

  private async late(now: Date, deliverWithin: number) {
    const rows = await this.db('orders as o').join('stores as s', 's.id', 'o.store_id')
      .whereNotIn('o.status', ['delivered', 'cancelled']).whereNotIn('o.payment_state', ['pending', 'failed'])
      .where('o.placed_at', '<=', new Date(now.getTime() - deliverWithin * 60_000))
      .where('o.placed_at', '>', new Date(now.getTime() - 24 * HOUR)) // older ones are forgotten orders, not news
      .orderBy('o.id').select<{ id: number; store_id: number; name: string; placed_at: Date }[]>('o.id', 'o.store_id', 's.name', 'o.placed_at');
    await this.tell('late', now, rows.map((o) => ({
      ref: String(o.id), storeId: Number(o.store_id), link: `/orders/ZK-${o.id}`,
      text: `ZK-${o.id} at ${o.name}: placed ${Math.floor((now.getTime() - o.placed_at.getTime()) / 60_000)} min ago`,
    })), [manager, owner, superAdmin], (n) => ({
      subject: n === 1 ? 'An order is late' : `${n} orders are late`,
      intro: `Orders should arrive within ${deliverWithin} minutes. ${n === 1 ? 'This one has' : 'These have'} not been delivered yet:`,
      action: 'See orders', link: '/orders',
    }));
  }

  /** What shoppers can't buy right now, in stores that are running. Hidden and archived products don't count. */
  private outOfStock() {
    return this.db('inventory as i').join('stores as s', 's.id', 'i.store_id').join('product_packs as k', 'k.id', 'i.pack_id').join('products as p', 'p.id', 'i.product_id')
      .where('i.stock', 0).where('i.hidden', false).where('k.active', true).where('p.status', 'live').whereIn('s.status', ['open', 'paused']);
  }

  private async forgetRefilled() {
    const told: string[] = await this.db('alerts_sent').where('kind', 'stock').pluck('ref');
    if (!told.length) return;
    const out = new Set((await this.outOfStock().select('i.store_id', 'i.pack_id')).map((r: { store_id: number; pack_id: number }) => `${r.store_id}:${r.pack_id}`));
    const back = told.filter((ref) => !out.has(ref));
    if (back.length) await this.db('alerts_sent').where('kind', 'stock').whereIn('ref', back).del();
  }

  private async stock(now: Date) {
    const rows = await this.outOfStock().orderBy(['s.name', 'p.name'])
      .select<{ store_id: number; pack_id: number; store: string; product: string; pack: string }[]>('i.store_id', 'i.pack_id', 's.name as store', 'p.name as product', 'k.label as pack');
    await this.tell('stock', now, rows.map((r) => ({
      ref: `${r.store_id}:${r.pack_id}`, storeId: Number(r.store_id), link: '/inventory', text: `${r.store}: ${r.product}, ${r.pack}`,
    })), [(p) => p.role.scope === 'store' && p.role.home === 'stock' && p.permissions.has('inventory.adjust'), manager, owner, superAdmin], (n) => ({
      subject: n === 1 ? 'A product ran out' : `${n} products ran out`,
      intro: `Shoppers can’t buy ${n === 1 ? 'this' : 'these'} until new stock comes in:`,
      action: 'Open inventory', link: '/inventory',
    }));
  }

  private async refunds(now: Date) {
    const recent = new Date(now.getTime() - 3 * 24 * HOUR);
    const helper = (p: StaffPrincipal) => p.role.scope === 'all' && p.permissions.has('tickets.reply');
    // 1. A shopper asks for money back: people who answer shoppers
    const tickets = await this.db('tickets as t').leftJoin('orders as o', 'o.id', 't.order_id').where({ 't.wants': 'refund', 't.by_phone': false })
      .whereNot('t.status', 'solved').where('t.created_at', '>', recent).orderBy('t.id')
      .select<{ id: number; order_id: number | null; store_id: number | null }[]>('t.id', 't.order_id', 't.store_id');
    await this.tell('ticket', now, tickets.map((t) => ({
      ref: String(t.id), storeId: t.store_id === null ? null : Number(t.store_id), link: `/support/TK-${t.id}`,
      text: `TK-${t.id}${t.order_id ? `, about ZK-${t.order_id}` : ''}`,
    })), [(p) => helper(p) && !superAdmin(p), superAdmin], (n) => ({
      subject: n === 1 ? 'A shopper asked for a refund' : `${n} shoppers asked for a refund`,
      intro: n === 1 ? 'This request came in:' : 'These requests came in:', action: 'Open support', link: '/support',
    }));
    // 2. A refund above the limit: people who may say yes
    const waiting = await this.db('refunds as r').join('orders as o', 'o.id', 'r.order_id').where('r.state', 'waiting').orderBy('r.id')
      .select<{ id: number; order_id: number; store_id: number; kind: string; amount: number; asked_by_name: string }[]>('r.id', 'r.order_id', 'o.store_id', 'r.kind', 'r.amount', 'r.asked_by_name');
    await this.tell('refund', now, waiting.map((r) => ({
      ref: String(r.id), storeId: Number(r.store_id), link: `/orders/ZK-${r.order_id}`,
      text: `${r.kind === 'refund' ? 'Refund' : 'Replacement'} of ${rupees(r.amount)} on ZK-${r.order_id}, asked by ${r.asked_by_name}`,
    })), [(p) => p.permissions.has('refunds.approve') && !superAdmin(p), superAdmin], (n) => ({
      subject: n === 1 ? 'A refund needs your approval' : `${n} refunds need your approval`,
      intro: `${n === 1 ? 'It is' : 'They are'} above the limit, so ${n === 1 ? 'it waits' : 'they wait'} for a yes or no:`, action: 'Open orders', link: '/orders',
    }));
  }

  /** Yesterday's numbers for store managers and owners, from 7 am India time. Not after 11 am: then the server was off, and it is old news. */
  private async daily(now: Date) {
    const today = indiaDay(now);
    const hour = (now.getTime() - dayStart(today).getTime()) / HOUR;
    if (hour < 7 || hour >= 11) return;
    const stores = new Map((await this.db('stores').whereIn('status', ['open', 'paused']).select<{ slug: string; name: string }[]>('slug', 'name')).map((s) => [s.slug, s.name]));
    for (const p of await this.people()) {
      if (!manager(p) && !owner(p)) continue;
      const mine = (await this.reports.daily(p, 1)).stores.filter((s) => stores.has(s.storeId));
      if (!mine.length || !(await this.claim('daily', [`${today}:${p.id}`], now)).length) continue;
      const total = mine.reduce((sum, s) => ({ orders: sum.orders + s.days[0].orders, sales: sum.sales + s.days[0].sales }), { orders: 0, sales: 0 });
      const day = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' }).format(dayStart(addDays(today, -1)));
      const sent = await this.send(p, {
        subject: `Yesterday: ${several(total.orders, 'order')}, ${rupees(total.sales)}`,
        intro: `Hi ${p.name}, this was ${day}:`,
        lines: mine.map((s) => {
          const d = s.days[0];
          return { text: `${stores.get(s.storeId)}: ${several(d.orders, 'order')}, ${rupees(d.sales)}${d.cancelled ? `, ${d.cancelled} cancelled` : ''}${d.minutes === null ? '' : `, delivered in ${Math.round(d.minutes)} min on average`}` };
        }),
        action: 'See reports', link: `${this.admin}/reports`,
      });
      if (!sent) { await this.release('daily', [`${today}:${p.id}`]); return; }
    }
  }

  /* ============================================================== sending */

  private async tell(kind: Kind, now: Date, facts: Fact[], groups: Groups, words: (n: number) => { subject: string; intro: string; action: string; link: string }) {
    if (!facts.length || now.getTime() < this.restUntil) return;
    const fresh = new Set(await this.claim(kind, facts.map((f) => f.ref), now));
    const news = facts.filter((f) => fresh.has(f.ref));
    if (!news.length) return;

    const people = await this.people();
    const perPerson = new Map<StaffPrincipal, Fact[]>();
    for (const f of news) {
      const near = people.filter((p) => f.storeId === null ? p.role.scope === 'all' : canSeeStore(p, f.storeId));
      const hearers = groups.map((g) => near.filter(g)).find((list) => list.length) ?? [];
      for (const p of hearers) perPerson.set(p, [...(perPerson.get(p) ?? []), f]);
    }

    const told = new Set<string>();
    const failed = new Set<string>();
    for (const [p, list] of perPerson) {
      const w = words(list.length);
      const lines = list.slice(0, MAX_LINES).map((f) => ({ text: f.text, link: this.admin + f.link }));
      const more = list.length - lines.length;
      const ok = await this.send(p, { ...w, link: this.admin + w.link, lines: more > 0 ? [...lines, { text: `and ${more} more` }] : lines });
      for (const f of list) (ok ? told : failed).add(f.ref);
      if (!ok) { for (const rest of perPerson.values()) for (const f of rest) if (!told.has(f.ref)) failed.add(f.ref); break; }
    }
    // Nobody heard these: try again later
    await this.release(kind, [...failed].filter((ref) => !told.has(ref)));
  }

  /** Marks them as told and gives back the ones that were new. Two servers looking at once can't both get the same one. */
  private async claim(kind: Kind, refs: string[], now: Date): Promise<string[]> {
    const known = new Set<string>(await this.db('alerts_sent').where({ kind }).whereIn('ref', refs).pluck('ref'));
    const mine: string[] = [];
    for (const ref of refs) {
      if (known.has(ref)) continue;
      const [result] = await this.db.raw<[{ affectedRows: number }]>('INSERT IGNORE INTO alerts_sent (kind, ref, sent_at) VALUES (?, ?, ?)', [kind, ref, now]);
      if (result.affectedRows) mine.push(ref);
    }
    return mine;
  }

  private async release(kind: Kind, refs: string[]) {
    if (refs.length) await this.db('alerts_sent').where({ kind }).whereIn('ref', refs).del();
  }

  private async people(): Promise<StaffPrincipal[]> {
    const ids: number[] = await this.db('staff').where('status', 'active').orderBy('id').pluck('id');
    return (await Promise.all(ids.map((id) => this.access.loadPrincipal(Number(id))))).filter((p) => p !== undefined);
  }

  private async send(to: StaffPrincipal, mail: AlertMail): Promise<boolean> {
    try {
      await this.mail.sendAlert(to.email, mail);
      return true;
    } catch (error) {
      this.restUntil = Date.now() + REST_MS;
      this.logger.warn(`Alert email not sent, next try in 10 minutes: ${(error as Error).message}`);
      return false;
    }
  }
}
