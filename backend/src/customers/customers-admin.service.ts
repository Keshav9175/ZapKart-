import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import { storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import type { AdminCustomer } from './customers-admin.schemas.js';

interface Row {
  id: number;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  photo_url: string | null;
  blocked: number;
  created_at: Date;
  orders: number | string | null;
  spent: number | string | null; // SUM comes back as text
}
interface AddressRow { customer_id: number; house: string; building: string | null; street: string; area: string; pincode: string }

/** Shoppers, the way the team sees them. */
@Injectable()
export class CustomersAdminService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
  ) {}

  /** The newest 1000 accounts. Store staff only see people who ordered from their stores. Deleted accounts never show. */
  async list(viewer: StaffPrincipal, id?: number): Promise<AdminCustomer[]> {
    const limit = storeLimit(viewer);
    if (limit && !limit.length) return [];
    const totals = this.db('orders').whereNotIn('payment_state', ['pending', 'failed']).whereNull('replaces_order_id')
      .modify((q) => { if (limit) q.whereIn('store_id', limit); if (id) q.where('customer_id', id); })
      .groupBy('customer_id')
      .select('customer_id', this.db.raw('COUNT(*) AS orders'), this.db.raw("SUM(CASE WHEN status = 'cancelled' THEN 0 ELSE total END) AS spent"))
      .as('t');
    const rows: Row[] = await this.db('customers as c')[limit ? 'join' : 'leftJoin'](totals, 't.customer_id', 'c.id')
      .whereNull('c.deleted_at')
      .modify((q) => { if (id) q.where('c.id', id); })
      .orderBy('c.id', 'desc').limit(1000)
      .select('c.id', 'c.first_name', 'c.last_name', 'c.phone', 'c.email', 'c.photo_url', 'c.blocked', 'c.created_at', 't.orders', 't.spent');
    if (!rows.length) return [];

    const addresses: AddressRow[] = await this.db('customer_addresses').whereIn('customer_id', rows.map((r) => r.id)).where('is_default', true)
      .select('customer_id', 'house', 'building', 'street', 'area', 'pincode');
    const home = new Map(addresses.map((a) => [Number(a.customer_id), a]));
    const contact = viewer.permissions.has('customers.contact');
    return rows.map((r) => {
      const a = home.get(Number(r.id));
      return {
        id: Number(r.id),
        name: [r.first_name, r.last_name].filter(Boolean).join(' ') || 'Shopper',
        photoUrl: r.photo_url,
        phone: contact ? r.phone : null,
        email: contact ? r.email : null,
        address: contact && a ? [a.house, a.building, a.street, a.area, a.pincode].filter(Boolean).join(', ') : null,
        area: a?.area ?? null,
        joinedAt: r.created_at.toISOString(),
        orders: Number(r.orders ?? 0),
        spent: Number(r.spent ?? 0),
        blocked: Boolean(r.blocked),
      };
    });
  }

  async setBlocked(viewer: StaffPrincipal, id: number, blocked: boolean): Promise<AdminCustomer> {
    const [shopper] = await this.list(viewer, id);
    // Someone this person can't see looks the same as a missing shopper
    if (!shopper) throw new NotFoundException({ code: 'NO_CUSTOMER', message: 'We can’t find this shopper.' });
    const changed = await this.db('customers').where({ id, blocked: !blocked }).whereNull('deleted_at').update({ blocked });
    if (changed) await this.activity.log({ by: viewer, area: 'orders', text: `${blocked ? 'Blocked' : 'Unblocked'} the shopper ${shopper.name}`, target: { type: 'customer', id } });
    return { ...shopper, blocked };
  }
}
