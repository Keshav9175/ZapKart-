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
const minutes = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} ${m === 60 ? 'hour' : 'hours'}` : `${m} min`);

/** Names the admin screens use, so the activity log reads like the screen. */
const labels: Record<keyof Settings, string> = {
  freeDeliveryFrom: 'free delivery from',
  deliveryFee: 'delivery fee',
  handlingFee: 'handling fee',
  minimumOrder: 'smallest order',
  maxPerItem: 'most of one item per order',
  packWithin: 'pack within',
  deliverWithin: 'late after',
  cashOnDelivery: 'cash on delivery',
  autoPause: 'making a store inactive when too many orders are waiting',
  alerts: 'alerts',
  replyTargets: 'reply times',
  refundLimit: 'refund approval limit',
  commission: 'commission from stores',
};
const alertNames: Record<string, string> = {
  late: 'Tell store managers about late orders',
  stock: 'Tell stock keepers when a product runs out',
  refund: 'Tell support about refund requests',
  dailyEmail: 'Email managers a daily summary at 7 am',
};
const replyNames: Record<string, string> = { moving: 'Order on its way', delivered: 'Order delivered', other: 'Everything else' };

/** Plain-English log lines for one changed setting, e.g. "Changed delivery fee from ₹25 to ₹30". */
function describe(key: keyof Settings, before: unknown, after: unknown): string[] {
  const name = labels[key];
  if (typeof after === 'boolean') return [`Turned ${after ? 'on' : 'off'} ${name}`];
  if (key === 'alerts' || key === 'replyTargets') {
    const was = (before ?? {}) as Record<string, unknown>;
    const now = after as Record<string, unknown>;
    return Object.keys(now)
      .filter((k) => was[k] !== now[k])
      .map((k) => (key === 'alerts'
        ? `Turned ${now[k] ? 'on' : 'off'} the alert “${alertNames[k] ?? k}”`
        : `Changed the reply time for “${replyNames[k] ?? k}” from ${minutes(Number(was[k]))} to ${minutes(Number(now[k]))}`));
  }
  const money = ['freeDeliveryFrom', 'deliveryFee', 'handlingFee', 'minimumOrder', 'refundLimit'].includes(key);
  const show = (v: unknown) => (money ? rupees(v as number)
    : key === 'packWithin' || key === 'deliverWithin' ? minutes(v as number)
    : key === 'commission' ? `${v}%`
    : String(v));
  return [`Changed ${name} from ${show(before)} to ${show(after)}`];
}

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
      for (const text of describe(key, before[key], after[key])) await this.activity.log({ by, area: 'settings', text });
    }
    return after;
  }
}
