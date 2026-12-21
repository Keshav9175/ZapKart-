import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import { MYSQL } from '../database/mysql.provider.js';
import type { AddressInput, AddressView } from './addresses.schemas.js';

/** More than this is a mistake or a bot. */
const MAX_ADDRESSES = 20;

interface AddressRow {
  id: number; kind: 'Home' | 'Work' | 'Other'; name: string | null; house: string; floor: string | null; building: string | null;
  landmark: string | null; street: string; area: string; pincode: string; receiver_name: string; receiver_phone: string; is_default: number;
}

/** "18, floor 2, Rose Apartments, 4th Cross, near the temple, HAL 2nd Stage": the same order as the website's form. */
export const addressLine = (a: Pick<AddressRow, 'house' | 'floor' | 'building' | 'street' | 'landmark' | 'area'>) =>
  [a.house, a.floor && `floor ${a.floor}`, a.building, a.street, a.landmark && `near ${a.landmark}`, a.area].filter(Boolean).join(', ');

export const toAddress = (r: AddressRow): AddressView => ({
  id: Number(r.id), kind: r.kind, name: r.name, house: r.house, floor: r.floor, building: r.building, landmark: r.landmark,
  street: r.street, area: r.area, pincode: r.pincode, receiverName: r.receiver_name, receiverPhone: r.receiver_phone,
  isDefault: Boolean(r.is_default), label: r.kind === 'Other' ? (r.name ?? 'Other') : r.kind, line: addressLine(r),
});

/**
 * A shopper's saved places. Every query has "customer_id = the logged-in shopper",
 * so nobody can read or change someone else's address by guessing its id.
 */
@Injectable()
export class AddressesService {
  constructor(@Inject(MYSQL) private readonly db: Knex) {}

  async list(customerId: number): Promise<AddressView[]> {
    const rows = await this.db('customer_addresses').where({ customer_id: customerId }).orderBy([{ column: 'is_default', order: 'desc' }, 'id']).select<AddressRow[]>('*');
    return rows.map(toAddress);
  }

  /** One address of this shopper. Used by checkout too. */
  async get(customerId: number, id: number, db: Knex | Knex.Transaction = this.db): Promise<AddressView> {
    const row = await db('customer_addresses').where({ id, customer_id: customerId }).first<AddressRow | undefined>();
    if (!row) throw new NotFoundException({ code: 'NO_ADDRESS', message: 'We can’t find this address. It may have been deleted.' });
    return toAddress(row);
  }

  private columns(a: AddressInput) {
    return {
      kind: a.kind, name: a.kind === 'Other' ? a.name : null, house: a.house, floor: a.floor ?? null, building: a.building ?? null,
      landmark: a.landmark ?? null, street: a.street, area: a.area, pincode: a.pincode, receiver_name: a.receiverName,
      receiver_phone: a.receiverPhone, lat: a.lat ?? null, lng: a.lng ?? null,
    };
  }

  async create(customerId: number, body: AddressInput): Promise<AddressView> {
    const id = await this.db.transaction(async (trx) => {
      // Locks this shopper's rows, so two saves at once can't both become the first (default) address
      const mine = await trx('customer_addresses').where({ customer_id: customerId }).forUpdate().select<{ id: number }[]>('id');
      if (mine.length >= MAX_ADDRESSES) throw new BadRequestException({ code: 'TOO_MANY', message: `You can save up to ${MAX_ADDRESSES} addresses. Delete one first.` });
      const [newId] = await trx('customer_addresses').insert({ ...this.columns(body), customer_id: customerId, is_default: mine.length === 0 });
      return newId;
    });
    return this.get(customerId, id);
  }

  async update(customerId: number, id: number, body: AddressInput): Promise<AddressView> {
    const changed = await this.db('customer_addresses').where({ id, customer_id: customerId }).update(this.columns(body));
    if (!changed) await this.get(customerId, id); // throws NO_ADDRESS
    return this.get(customerId, id);
  }

  /** Deleting the default makes the oldest other address the default. Old orders keep their own copy. */
  async remove(customerId: number, id: number): Promise<void> {
    await this.db.transaction(async (trx) => {
      const row = await trx('customer_addresses').where({ id, customer_id: customerId }).forUpdate().first<AddressRow | undefined>();
      if (!row) throw new NotFoundException({ code: 'NO_ADDRESS', message: 'We can’t find this address. It may have been deleted.' });
      await trx('customer_addresses').where({ id }).delete();
      if (row.is_default) {
        const next = await trx('customer_addresses').where({ customer_id: customerId }).orderBy('id').first<{ id: number } | undefined>('id');
        if (next) await trx('customer_addresses').where({ id: next.id }).update({ is_default: true });
      }
    });
  }

  /** Exactly one default: this one on, every other one off, in one statement. */
  async setDefault(customerId: number, id: number): Promise<void> {
    await this.get(customerId, id);
    await this.db('customer_addresses').where({ customer_id: customerId }).update({ is_default: this.db.raw('id = ?', [id]) });
  }
}
