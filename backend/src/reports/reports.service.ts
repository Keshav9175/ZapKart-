import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { StaffPrincipal } from '../access/access.service.js';
import { addDays, dateText, dayStart, indiaDay, indiaDaySql } from '../common/india-time.js';
import { MYSQL } from '../database/mysql.provider.js';
import type { DailyReport } from './reports.schemas.js';

interface TotalsRow { store_id: number; d?: Date | string; orders: string | number; sales: string | number; cancelled: string | number; minutes: string | number | null }

/**
 * Report numbers, counted with GROUP BY from MySQL orders. The same orders the admin lists count:
 * no unpaid or failed online payments, and no free replacements.
 */
@Injectable()
export class ReportsService {
  constructor(@Inject(MYSQL) private readonly db: Knex) {}

  private async storesFor(viewer: StaffPrincipal) {
    const q = this.db('stores').orderBy('id').select<{ id: number; slug: string }[]>('id', 'slug');
    if (viewer.role.scope !== 'all') q.whereIn('id', viewer.storeIds.length ? viewer.storeIds : [0]);
    return q;
  }

  /** Orders placed in [from, to) for these stores, totalled per store (and per India day when byDay). */
  private totals(storeIds: number[], from: Date, to: Date, byDay: boolean) {
    const q = this.db('orders').whereIn('store_id', storeIds.length ? storeIds : [0])
      .where('placed_at', '>=', from).where('placed_at', '<', to)
      .whereNotIn('payment_state', ['pending', 'failed']).whereNull('replaces_order_id')
      .select<TotalsRow[]>(
        'store_id',
        this.db.raw("SUM(status <> 'cancelled') as orders"),
        this.db.raw("SUM(CASE WHEN status <> 'cancelled' THEN total ELSE 0 END) as sales"),
        this.db.raw("SUM(status = 'cancelled') as cancelled"),
        this.db.raw("AVG(CASE WHEN status = 'delivered' THEN TIMESTAMPDIFF(SECOND, placed_at, delivered_at) END) / 60 as minutes"),
      )
      .groupBy('store_id');
    if (byDay) q.select(this.db.raw(`${indiaDaySql('placed_at')} as d`)).groupByRaw(indiaDaySql('placed_at'));
    return q;
  }

  private static numbers(r: TotalsRow | undefined) {
    return {
      orders: Number(r?.orders ?? 0), sales: Number(r?.sales ?? 0), cancelled: Number(r?.cancelled ?? 0),
      minutes: r?.minutes === null || r?.minutes === undefined ? null : Math.round(Number(r.minutes) * 10) / 10,
    };
  }

  /** The last `days` full India days (today left out), per store, oldest first. Days without orders are zeros. */
  async daily(viewer: StaffPrincipal, days: number): Promise<DailyReport> {
    const stores = await this.storesFor(viewer);
    const today = indiaDay(new Date());
    const list = Array.from({ length: days }, (_, i) => addDays(today, i - days));
    const rows = await this.totals(stores.map((s) => s.id), dayStart(list[0]), dayStart(today), true);
    const at = new Map(rows.map((r) => [`${r.store_id}:${dateText(r.d!)}`, r]));
    return {
      days: list,
      stores: stores.map((s) => ({ storeId: s.slug, days: list.map((d) => ReportsService.numbers(at.get(`${s.id}:${d}`))) })),
    };
  }

  /** The same weekday last week, from its midnight up to this time of day: what Home compares today with. */
  async lastWeek(viewer: StaffPrincipal) {
    const stores = await this.storesFor(viewer);
    const then = new Date(Date.now() - 7 * 86_400_000);
    const rows = await this.totals(stores.map((s) => s.id), dayStart(indiaDay(then)), then, false);
    const of = new Map(rows.map((r) => [Number(r.store_id), r]));
    return { stores: stores.map((s) => ({ storeId: s.slug, ...ReportsService.numbers(of.get(Number(s.id))) })) };
  }
}
