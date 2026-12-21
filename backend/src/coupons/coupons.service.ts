import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import type { StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import { couponLines, couponOff, couponProblem, type CouponLine, type CouponRule } from './coupons.rules.js';
import type { AdminOfferView, CouponView, OfferInput } from './coupons.schemas.js';

type Db = Knex | Knex.Transaction;

interface CouponRow {
  id: number; code: string; kind: CouponRule['kind']; amount: number | null; percent: number | null; up_to: number | null; min_order: number;
  starts_at: Date; ends_at: Date; total_uses: number | null; used: number; per_shopper: number | null;
  new_only: number; hidden: number; paused: number; created_at: Date;
}
type Loaded = CouponRow & { storeIds: number[]; categoryIds: number[]; storeSlugs: string[]; categorySlugs: string[] };

/** What a coupon did to one order. Saved on the order as a copy. */
export interface AppliedCoupon {
  couponId: number;
  code: string;
  off: number;
  delivery: boolean;
  /** Packs it worked on (category coupons only). */
  packIds?: number[];
}

/** A cart line as checkout sees it. */
export interface CheckoutLine extends CouponLine {
  packId: number;
}

const iso = (d: Date) => new Date(d).toISOString();
const problem = (message: string, code?: string): never => {
  throw new ConflictException({ code: 'COUPON_PROBLEM', coupon: code, message });
};

/**
 * Coupon codes (Phase 6): the public list for the cart, checking a code at checkout, and the admin's offers.
 * The count of uses is kept on the coupon row and changed inside the order's own transaction:
 * it goes up only while below the limit (one conditional statement), and down again when that order is cancelled.
 */
@Injectable()
export class CouponsService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
  ) {}

  /* ================================================================ reading */

  /** Rows with their store and category lists. */
  private async load(rows: CouponRow[], db: Db = this.db): Promise<Loaded[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [stores, categories] = await Promise.all([
      db('coupon_stores as cs').join('stores as s', 's.id', 'cs.store_id').whereIn('cs.coupon_id', ids).select<{ coupon_id: number; id: number; slug: string }[]>('cs.coupon_id', 's.id', 's.slug'),
      db('coupon_categories as cc').join('categories as c', 'c.id', 'cc.category_id').whereIn('cc.coupon_id', ids).select<{ coupon_id: number; id: number; slug: string }[]>('cc.coupon_id', 'c.id', 'c.slug'),
    ]);
    return rows.map((r) => {
      const s = stores.filter((x) => Number(x.coupon_id) === Number(r.id));
      const c = categories.filter((x) => Number(x.coupon_id) === Number(r.id));
      return { ...r, id: Number(r.id), storeIds: s.map((x) => Number(x.id)), storeSlugs: s.map((x) => x.slug), categoryIds: c.map((x) => Number(x.id)), categorySlugs: c.map((x) => x.slug) };
    });
  }

  private rule(c: Loaded): CouponRule {
    return {
      kind: c.kind, amount: c.amount, percent: c.percent, upTo: c.up_to, minOrder: c.min_order, startsAt: new Date(c.starts_at), endsAt: new Date(c.ends_at),
      totalUses: c.total_uses, used: c.used, perShopper: c.per_shopper, newOnly: !!c.new_only, paused: !!c.paused, storeIds: c.storeIds, categoryIds: c.categoryIds,
    };
  }

  private view(c: Loaded): CouponView {
    return {
      code: c.code, kind: c.kind, amount: c.amount, percent: c.percent, upTo: c.up_to, minOrder: c.min_order, startsAt: iso(c.starts_at), endsAt: iso(c.ends_at),
      totalUses: c.total_uses, used: c.used, perShopper: c.per_shopper, newOnly: !!c.new_only, storeIds: c.storeSlugs, categoryIds: c.categorySlugs, hidden: !!c.hidden, paused: !!c.paused,
    };
  }

  /** For the cart's list: not hidden, not paused, not over. Ones that start later come too, so the cart can show them on time. */
  async publicList(): Promise<CouponView[]> {
    const rows = await this.db('coupons').where({ hidden: false, paused: false }).where('ends_at', '>', new Date()).orderBy('starts_at').limit(200).select<CouponRow[]>('*');
    return (await this.load(rows)).map((c) => this.view(c));
  }

  /** A typed code, hidden ones too. Paused or ended ones come back as they are: the cart explains why they don't work. */
  async byCode(code: string): Promise<CouponView> {
    const row = await this.db('coupons').where({ code }).first<CouponRow | undefined>();
    if (!row) throw new NotFoundException({ code: 'NO_COUPON', message: 'This code doesn’t work. Check the spelling.' });
    return this.view((await this.load([row]))[0]);
  }

  /** Orders that count for "new shopper" and "uses per shopper": every order that wasn't cancelled. */
  private counted(db: Db, customerId: number) {
    return db('orders').where({ customer_id: customerId }).whereNot('status', 'cancelled');
  }

  async mine(customerId: number): Promise<{ newShopper: boolean; uses: Record<string, number> }> {
    const [orders, uses] = await Promise.all([
      this.counted(this.db, customerId).count<{ n: number }[]>({ n: '*' }),
      this.counted(this.db, customerId).join('coupons as c', 'c.id', 'orders.coupon_id').groupBy('c.code').select<{ code: string; n: number }[]>('c.code', this.db.raw('COUNT(*) as n')),
    ]);
    return { newShopper: Number(orders[0].n) === 0, uses: Object.fromEntries(uses.map((u) => [u.code, Number(u.n)])) };
  }

  /* =============================================================== checkout */

  /**
   * Checks a code against an order and works out what it takes off. Throws 409 COUPON_PROBLEM with the reason.
   * Inside the order's transaction (`lock`), the coupon row is locked first: two orders using the
   * same code wait for each other, so "uses per shopper" and the total limit can't be passed by clicking twice.
   */
  async apply(db: Db, code: string, at: { customerId: number; storeId: number; lines: CheckoutLine[]; deliveryFee: number }, lock = false): Promise<AppliedCoupon> {
    const row = await db('coupons').where({ code }).modify((q) => { if (lock) q.forUpdate(); }).first<CouponRow | undefined>();
    if (!row) return problem('This code doesn’t work. Check the spelling.', code);
    const c = (await this.load([row], db))[0];
    const rule = this.rule(c);
    const [orders, mine] = await Promise.all([
      this.counted(db, at.customerId).count<{ n: number }[]>({ n: '*' }),
      this.counted(db, at.customerId).where({ coupon_id: c.id }).count<{ n: number }[]>({ n: '*' }),
    ]);
    const names = rule.storeIds.length || rule.categoryIds.length ? await this.names(db, rule) : { stores: new Map<number, string>(), categories: new Map<number, string>() };
    const why = couponProblem(rule, {
      lines: at.lines, storeId: at.storeId, deliveryFee: at.deliveryFee, now: new Date(),
      newShopper: Number(orders[0].n) === 0, usedByShopper: Number(mine[0].n),
      storeName: (id) => names.stores.get(id) ?? 'another store', categoryName: (id) => names.categories.get(id) ?? 'other items',
    });
    if (why) return problem(why, c.code);
    return {
      couponId: c.id, code: c.code, off: couponOff(rule, at.lines, at.deliveryFee), delivery: c.kind === 'delivery',
      ...(c.categoryIds.length && { packIds: couponLines(rule, at.lines).map((l) => l.packId) }),
    };
  }

  /** Takes one use, inside the order's transaction. Only while below the limit: 0 rows changed = fully used. */
  async take(trx: Knex.Transaction, couponId: number, code: string) {
    const took = await trx('coupons').where({ id: couponId }).where((w) => w.whereNull('total_uses').orWhereRaw('used < total_uses')).increment('used', 1);
    if (!took) problem('This code has been fully used.', code);
  }

  /** A cancelled order gives its use back. */
  async giveBack(trx: Knex.Transaction, couponId: number) {
    await trx('coupons').where({ id: couponId }).where('used', '>', 0).decrement('used', 1);
  }

  private async names(db: Db, rule: CouponRule) {
    const [stores, categories] = await Promise.all([
      db('stores').whereIn('id', rule.storeIds).select<{ id: number; name: string }[]>('id', 'name'),
      db('categories').whereIn('id', rule.categoryIds).select<{ id: number; name: string }[]>('id', 'name'),
    ]);
    return { stores: new Map(stores.map((s) => [Number(s.id), s.name])), categories: new Map(categories.map((c) => [Number(c.id), c.name])) };
  }

  /* ================================================================== admin */

  private async adminViews(rows: CouponRow[]): Promise<AdminOfferView[]> {
    const loaded = await this.load(rows);
    if (!loaded.length) return [];
    const stats = await this.db('orders').whereIn('coupon_id', loaded.map((c) => c.id)).whereNot('status', 'cancelled').whereNotIn('payment_state', ['pending', 'failed'])
      .groupBy('coupon_id').select<{ coupon_id: number; orders: number; given: number; sales: number }[]>('coupon_id', this.db.raw('COUNT(*) as orders'), this.db.raw('SUM(coupon_off) as given'), this.db.raw('SUM(total) as sales'));
    // Any order at all, cancelled ones too: the code and discount are part of those orders now
    const ever = new Set((await this.db('orders').whereIn('coupon_id', loaded.map((c) => c.id)).distinct('coupon_id')).map((r: { coupon_id: number }) => Number(r.coupon_id)));
    return loaded.map((c) => {
      const s = stats.find((x) => Number(x.coupon_id) === c.id);
      return {
        ...this.view(c), id: c.id, createdAt: iso(c.created_at), locked: ever.has(c.id),
        stats: { orders: Number(s?.orders ?? 0), given: Number(s?.given ?? 0), sales: Number(s?.sales ?? 0) },
      };
    });
  }

  async adminList(): Promise<AdminOfferView[]> {
    return this.adminViews(await this.db('coupons').orderBy('id', 'desc').limit(1000).select<CouponRow[]>('*'));
  }

  async adminGet(id: number): Promise<AdminOfferView> {
    const row = await this.db('coupons').where({ id }).first<CouponRow | undefined>();
    if (!row) throw new NotFoundException({ code: 'NO_OFFER', message: 'We can’t find this offer.' });
    return (await this.adminViews([row]))[0];
  }

  /** Orders that used it (not cancelled), newest first. */
  async uses(id: number) {
    await this.adminGet(id);
    const rows = await this.db('orders as o').join('customers as c', 'c.id', 'o.customer_id').join('stores as s', 's.id', 'o.store_id')
      .where('o.coupon_id', id).whereNot('o.status', 'cancelled').whereNotIn('o.payment_state', ['pending', 'failed']).orderBy('o.id', 'desc').limit(500)
      .select<{ id: number; customer_id: number; first_name: string | null; last_name: string | null; slug: string; placed_at: Date; coupon_off: number; total: number }[]>(
        'o.id', 'o.customer_id', 'c.first_name', 'c.last_name', 's.slug', 'o.placed_at', 'o.coupon_off', 'o.total');
    return rows.map((r) => ({
      orderId: `ZK-${r.id}`, customerId: Number(r.customer_id), customerName: [r.first_name, r.last_name].filter(Boolean).join(' ') || 'Shopper',
      storeId: r.slug, at: iso(r.placed_at), off: r.coupon_off, total: r.total,
    }));
  }

  /** Store and category slugs → database ids. Unknown slugs → 400 with the field the form marks. */
  private async ids(body: OfferInput) {
    const find = async (table: 'stores' | 'categories', wanted: string[] | undefined, field: string, what: string) => {
      if (!wanted?.length) return [];
      const rows = await this.db(table).whereIn('slug', wanted).select<{ id: number; slug: string }[]>('id', 'slug');
      if (rows.length !== new Set(wanted).size) throw new BadRequestException({ code: 'INVALID_INPUT', field, message: `One of the ${what} doesn’t exist any more. Reload the page.` });
      return rows.map((r) => Number(r.id));
    };
    return { stores: await find('stores', body.storeIds, 'storeIds', 'stores'), categories: await find('categories', body.categoryIds, 'categoryIds', 'categories') };
  }

  private columns(body: OfferInput) {
    return {
      code: body.code, kind: body.kind,
      amount: body.kind === 'amount' ? body.amount ?? null : null,
      percent: body.kind === 'percent' ? body.percent ?? null : null,
      up_to: body.kind === 'percent' ? body.upTo ?? null : null,
      min_order: body.minOrder, starts_at: new Date(body.startsAt), ends_at: new Date(body.endsAt),
      total_uses: body.totalUses ?? null, per_shopper: body.perShopper ?? null, new_only: body.newOnly, hidden: body.hidden,
    };
  }

  private async saveLinks(trx: Knex.Transaction, id: number, links: { stores: number[]; categories: number[] }) {
    await trx('coupon_stores').where({ coupon_id: id }).delete();
    await trx('coupon_categories').where({ coupon_id: id }).delete();
    if (links.stores.length) await trx('coupon_stores').insert(links.stores.map((store_id) => ({ coupon_id: id, store_id })));
    if (links.categories.length) await trx('coupon_categories').insert(links.categories.map((category_id) => ({ coupon_id: id, category_id })));
  }

  private async codeTaken(code: string, notId?: number) {
    const same = await this.db('coupons').where({ code }).modify((q) => { if (notId) q.whereNot({ id: notId }); }).first('id');
    if (same) throw new ConflictException({ code: 'CODE_TAKEN', field: 'code', message: 'This code is taken. Choose another one.' });
  }

  async create(body: OfferInput, viewer: StaffPrincipal): Promise<AdminOfferView> {
    // A little slack, so a form filled in at "now" isn't refused a second later
    if (new Date(body.startsAt).getTime() < Date.now() - 5 * 60_000) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'startsAt', message: 'Choose a time from now on.' });
    if (new Date(body.endsAt) <= new Date()) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'endsAt', message: 'This time has passed.' });
    await this.codeTaken(body.code);
    const links = await this.ids(body);
    let id: number;
    try {
      id = await this.db.transaction(async (trx) => {
        const [newId] = await trx('coupons').insert({ ...this.columns(body), created_by: viewer.id });
        await this.saveLinks(trx, newId, links);
        return newId;
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ConflictException({ code: 'CODE_TAKEN', field: 'code', message: 'This code is taken. Choose another one.' });
      throw error;
    }
    await this.activity.log({ by: viewer, area: 'offers', text: `Added the offer ${body.code}`, target: { type: 'coupon', id } });
    return this.adminGet(id);
  }

  /** Has any order used it? Then its code and discount are part of those orders and can't change. */
  private async everUsed(id: number) {
    return !!(await this.db('orders').where({ coupon_id: id }).first('id'));
  }

  async update(id: number, body: OfferInput, viewer: StaffPrincipal): Promise<AdminOfferView> {
    const before = await this.adminGet(id);
    if (new Date(before.endsAt) <= new Date()) throw new ConflictException({ code: 'OFFER_ENDED', message: 'This offer has ended. Copy it to run it again.' });
    if (new Date(body.endsAt) <= new Date()) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'endsAt', message: 'This time has passed.' });
    const sameStart = new Date(body.startsAt).getTime() === new Date(before.startsAt).getTime();
    if (!sameStart && new Date(body.startsAt).getTime() < Date.now() - 5 * 60_000) {
      throw new BadRequestException({ code: 'INVALID_INPUT', field: 'startsAt', message: 'Choose a time from now on.' });
    }
    if (body.totalUses != null && body.totalUses < before.used) {
      throw new BadRequestException({ code: 'INVALID_INPUT', field: 'totalUses', message: `It was used ${before.used} time${before.used === 1 ? '' : 's'} already.` });
    }
    if (await this.everUsed(id)) {
      // Only the end, the limits, "new shoppers only" and "show in the list" may change
      const next = this.columns(body);
      const fixed = !sameStart || next.code !== before.code || next.kind !== before.kind || next.amount !== before.amount || next.percent !== before.percent
        || next.up_to !== before.upTo || next.min_order !== before.minOrder
        || [...(body.storeIds ?? [])].sort().join() !== [...before.storeIds].sort().join()
        || [...(body.categoryIds ?? [])].sort().join() !== [...before.categoryIds].sort().join();
      if (fixed) throw new ConflictException({ code: 'OFFER_USED', message: 'Orders used this offer, so its code and discount can’t change. Copy it to change them.' });
    }
    await this.codeTaken(body.code, id);
    const links = await this.ids(body);
    await this.db.transaction(async (trx) => {
      await trx('coupons').where({ id }).update(this.columns(body));
      await this.saveLinks(trx, id, links);
    });
    await this.activity.log({ by: viewer, area: 'offers', text: `Updated the offer ${body.code}`, target: { type: 'coupon', id } });
    return this.adminGet(id);
  }

  async setPaused(id: number, paused: boolean, viewer: StaffPrincipal): Promise<AdminOfferView> {
    const offer = await this.adminGet(id);
    if (new Date(offer.endsAt) <= new Date()) throw new ConflictException({ code: 'OFFER_ENDED', message: 'This offer has ended. Copy it to run it again.' });
    if (offer.paused !== paused) {
      await this.db('coupons').where({ id }).update({ paused });
      await this.activity.log({ by: viewer, area: 'offers', text: `${paused ? 'Paused' : 'Resumed'} the offer ${offer.code}`, target: { type: 'coupon', id } });
    }
    return this.adminGet(id);
  }

  /** Ends it now. It can't start again; the admin copies it instead. */
  async end(id: number, viewer: StaffPrincipal): Promise<AdminOfferView> {
    const offer = await this.adminGet(id);
    if (new Date(offer.endsAt) <= new Date()) return offer;
    const now = new Date();
    await this.db('coupons').where({ id }).update({ ends_at: now, starts_at: this.db.raw('LEAST(starts_at, ?)', [now]) });
    await this.activity.log({ by: viewer, area: 'offers', text: `Ended the offer ${offer.code}`, target: { type: 'coupon', id } });
    return this.adminGet(id);
  }

  /** Only an offer no order ever used. A used one is ended instead, so old orders keep pointing at it. */
  async remove(id: number, viewer: StaffPrincipal) {
    const offer = await this.adminGet(id);
    if (await this.everUsed(id)) throw new ConflictException({ code: 'OFFER_USED', message: 'Orders used this offer, so it can’t be deleted. End it instead.' });
    await this.db('coupons').where({ id }).delete();
    await this.activity.log({ by: viewer, area: 'offers', text: `Deleted the offer ${offer.code}`, target: { type: 'coupon', id } });
  }
}
