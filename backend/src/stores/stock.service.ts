import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import { canSeeStore, storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import type { PublicStore, StockChange, StockHide, StockRow } from './stores.schemas.js';

interface InventoryRow {
  store_id: number; pack_id: number; product_id: number; slug: string; label: string; name: string;
  stock: number; reorder_at: number; hidden: number;
}

const noStore = () => new NotFoundException({ code: 'NO_STORE', message: 'This store does not exist, or is not one of yours.' });
/** "14:05" in India: stores open and close by Indian time, wherever the server runs. */
const timeInIndia = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());

/**
 * Stock per store per pack. Every change is ONE statement that reads and writes together
 * (stock = stock - 3 … WHERE stock >= 3), never "read, subtract in code, write": two people
 * changing the same shelf at once can't lose an update or push it below 0.
 */
@Injectable()
export class StockService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
  ) {}

  /* ------------------------------------------------------------ admin */

  private rows() {
    return this.db('inventory as i')
      .join('product_packs as k', 'k.id', 'i.pack_id')
      .join('products as p', 'p.id', 'i.product_id')
      .where('k.active', true) // sizes no longer sold keep their rows (past orders), but don't show
      .select('i.store_id', 'i.pack_id', 'i.product_id', 'p.slug', 'k.label', 'p.name', 'i.stock', 'i.reorder_at', 'i.hidden');
  }

  private toRow(r: InventoryRow): StockRow {
    return {
      storeId: Number(r.store_id), packId: Number(r.pack_id), productId: Number(r.product_id), productSlug: r.slug, packLabel: r.label,
      stock: r.stock, reorderAt: r.reorder_at, hidden: Boolean(r.hidden),
    };
  }

  async list(viewer: StaffPrincipal, storeId?: number): Promise<StockRow[]> {
    const query = this.rows().orderBy(['i.store_id', 'i.product_id', 'k.sort_order']);
    if (storeId) {
      if (!canSeeStore(viewer, storeId)) throw noStore();
      query.where('i.store_id', storeId);
    } else {
      const limit = storeLimit(viewer);
      if (limit) query.whereIn('i.store_id', limit.length ? limit : [0]);
    }
    return ((await query) as InventoryRow[]).map((r) => this.toRow(r));
  }

  private async one(storeId: number, packId: number, db: Knex | Knex.Transaction = this.db) {
    const row = await this.rows().where({ 'i.store_id': storeId, 'i.pack_id': packId }).first();
    return row as InventoryRow | undefined;
  }

  async change(storeId: number, packId: number, body: StockChange, viewer: StaffPrincipal): Promise<StockRow> {
    if (!canSeeStore(viewer, storeId)) throw noStore();
    const store = await this.db('stores').where({ id: storeId }).first<{ name: string } | undefined>('name');
    if (!store) throw noStore();
    const pack = await this.db('product_packs').where({ id: packId, active: true }).first<{ product_id: number } | undefined>('product_id');
    if (!pack) throw new NotFoundException({ code: 'NO_PACK', message: 'This pack does not exist.' });

    // A pack added after the store opened may have no row yet: start it at 0
    await this.db('inventory').insert({ store_id: storeId, pack_id: packId, product_id: pack.product_id, stock: 0, reorder_at: 5 }).onConflict(['store_id', 'pack_id']).ignore();
    const before = (await this.one(storeId, packId))!;
    const name = `${before.name}, ${before.label}`;
    const lines: string[] = [];

    if (body.change) {
      const { kind, amount, reason } = body.change;
      const where = this.db('inventory').where({ store_id: storeId, pack_id: packId });
      if (kind === 'receive') {
        await where.update({ stock: this.db.raw('stock + ?', [amount]) });
        lines.push(`Received ${amount} × ${name}`);
      } else if (kind === 'remove') {
        const changed = await where.andWhere('stock', '>=', amount).update({ stock: this.db.raw('stock - ?', [amount]) });
        if (!changed) {
          const now = (await this.one(storeId, packId))!.stock;
          throw new ConflictException({ code: 'NOT_ENOUGH', field: 'amount', message: `Only ${now} on the shelf.` });
        }
        lines.push(`Removed ${amount} × ${name}${reason ? `: ${reason.toLowerCase()}` : ''}`);
      } else {
        await where.update({ stock: amount });
        if (amount !== before.stock) lines.push(body.undo ? `Undid a stock change for ${name}` : `Corrected the count of ${name} from ${before.stock} to ${amount}`);
      }
    }
    if (body.reorderAt !== undefined && body.reorderAt !== before.reorder_at) {
      await this.db('inventory').where({ store_id: storeId, pack_id: packId }).update({ reorder_at: body.reorderAt });
      if (!lines.length) lines.push(`Set the alert level of ${name} to ${body.reorderAt}`);
    }

    for (const text of lines) await this.activity.log({ by: viewer, area: 'inventory', text, storeId });
    return this.toRow((await this.one(storeId, packId))!);
  }

  /** Stop (or start again) selling some packs at one store. The counts stay as they are. */
  async hide(body: StockHide, viewer: StaffPrincipal): Promise<{ changed: number }> {
    if (!canSeeStore(viewer, body.storeId)) throw noStore();
    const changed = await this.db('inventory').where({ store_id: body.storeId }).whereIn('pack_id', body.packIds).update({ hidden: body.hidden });
    if (changed) {
      const first = await this.rows().where({ 'i.store_id': body.storeId, 'i.pack_id': body.packIds[0] }).first();
      const what = body.packIds.length > 1 ? `${body.packIds.length} items` : first ? (first as InventoryRow).name : 'an item';
      await this.activity.log({ by: viewer, area: 'inventory', text: `${body.hidden ? 'Hid' : 'Showed'} ${what} ${body.hidden ? 'from' : 'to'} shoppers`, storeId: body.storeId });
    }
    return { changed };
  }

  /* ------------------------------------------------------------ website */

  /** Stores shoppers can pick: active and inactive ones (inactive shows "closed for now"). Not ones being set up or archived. */
  async publicStores(): Promise<PublicStore[]> {
    const stores = await this.db('stores').whereIn('status', ['open', 'paused']).orderBy('name')
      .select<{ id: number; slug: string; name: string; eta_minutes: number; status: string; opens_at: string; closes_at: string }[]>('id', 'slug', 'name', 'eta_minutes', 'status', 'opens_at', 'closes_at');
    if (!stores.length) return [];
    const ids = stores.map((s) => s.id);
    const [pins, live, onSale] = await Promise.all([
      this.db('store_pincodes').whereIn('store_id', ids).orderBy('pincode').select<{ store_id: number; pincode: string }[]>('store_id', 'pincode'),
      this.db('products').where({ status: 'live' }).select<{ id: number; slug: string }[]>('id', 'slug'),
      // Per store, the products that have at least one pack on the shelf and not hidden
      this.db('inventory').whereIn('store_id', ids).where('stock', '>', 0).where({ hidden: false }).distinct<{ store_id: number; product_id: number }[]>('store_id', 'product_id'),
    ]);
    const now = timeInIndia();
    return stores.map((s) => {
      const has = new Set(onSale.filter((r) => Number(r.store_id) === Number(s.id)).map((r) => Number(r.product_id)));
      const opensAt = s.opens_at.slice(0, 5);
      const closesAt = s.closes_at.slice(0, 5);
      return {
        id: s.slug, name: `ZapKart ${s.name}`, etaMinutes: s.eta_minutes, opensAt, closesAt,
        pincodes: pins.filter((p) => Number(p.store_id) === Number(s.id)).map((p) => p.pincode),
        open: s.status === 'open' && now >= opensAt && now < closesAt,
        paused: s.status === 'paused',
        unavailable: live.filter((p) => !has.has(Number(p.id))).map((p) => p.slug),
      };
    });
  }

  /** Units of every pack at one store, for "Only 3 left" and "Sold out". Hidden packs count as 0. */
  async publicStock(slug: string) {
    const store = await this.db('stores').where({ slug }).whereIn('status', ['open', 'paused']).first<{ id: number } | undefined>('id');
    if (!store) throw new NotFoundException({ code: 'NO_STORE', message: 'We don’t have a store with this name.' });
    const rows = await this.db('inventory').where({ store_id: store.id }).select<{ pack_id: number; stock: number; hidden: number }[]>('pack_id', 'stock', 'hidden');
    return { store: slug, items: rows.map((r) => ({ packId: Number(r.pack_id), stock: r.hidden ? 0 : r.stock })) };
  }
}
