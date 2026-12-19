import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import type { Settings, SettingsUpdate } from './settings.schemas.js';

/** camelCase name → column name. */
const columns: Record<keyof Settings, string> = {
  freeDeliveryFrom: 'free_delivery_from',
  deliveryFee: 'delivery_fee',
  handlingFee: 'handling_fee',
  minimumOrder: 'minimum_order',
  maxPerItem: 'max_per_item',
  packWithin: 'pack_within',
  deliverWithin: 'deliver_within',
  cashOnDelivery: 'cash_on_delivery',
  autoPause: 'auto_pause',
  alerts: 'alerts',
  replyTargets: 'reply_targets',
  refundLimit: 'refund_limit',
  commission: 'commission',
};

const json = (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value);
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`;

/**
 * The one settings row. Read on almost every cart and order, so it is kept in memory
 * and read again from MySQL at most once a minute (or right after a change).
 */
@Injectable()
export class SettingsService {
  private cached?: { value: Settings; at: number };

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
  ) {}

  async get(): Promise<Settings> {
    if (this.cached && Date.now() - this.cached.at < 60_000) return this.cached.value;
    const row = await this.db('settings').where({ id: 1 }).first();
    const value: Settings = {
      freeDeliveryFrom: row.free_delivery_from,
      deliveryFee: row.delivery_fee,
      handlingFee: row.handling_fee,
      minimumOrder: row.minimum_order,
      maxPerItem: row.max_per_item,
      packWithin: row.pack_within,
      deliverWithin: row.deliver_within,
      cashOnDelivery: Boolean(row.cash_on_delivery),
      autoPause: Boolean(row.auto_pause),
      alerts: json(row.alerts),
      replyTargets: json(row.reply_targets),
      refundLimit: row.refund_limit,
      commission: Number(row.commission),
    };
    this.cached = { value, at: Date.now() };
    return value;
  }

  async getPublic() {
    const s = await this.get();
    return {
      freeDeliveryFrom: s.freeDeliveryFrom, deliveryFee: s.deliveryFee, handlingFee: s.handlingFee, minimumOrder: s.minimumOrder,
      maxPerItem: s.maxPerItem, deliverWithin: s.deliverWithin, cashOnDelivery: s.cashOnDelivery,
    };
  }

  async update(changes: SettingsUpdate, by: StaffPrincipal): Promise<Settings> {
    const before = await this.get();
    const row: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(changes) as [keyof Settings, unknown][]) {
      row[columns[key]] = typeof value === 'object' && value !== null ? JSON.stringify(value) : value;
    }
    await this.db('settings').where({ id: 1 }).update(row);
    this.cached = undefined;
    const after = await this.get();

    // One readable log line per changed setting.
    for (const key of Object.keys(changes) as (keyof Settings)[]) {
      if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
      const money = ['freeDeliveryFrom', 'deliveryFee', 'handlingFee', 'minimumOrder', 'refundLimit'].includes(key);
      const show = (v: unknown) => (money ? rupees(v as number) : typeof v === 'object' ? JSON.stringify(v) : String(v));
      await this.activity.log({ by: by, area: 'settings', text: `Changed ${key} from ${show(before[key])} to ${show(after[key])}` });
    }
    return after;
  }
}
