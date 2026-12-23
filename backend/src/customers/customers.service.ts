import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { MYSQL } from '../database/mysql.provider.js';

/** A shopper, the way the rest of the backend uses it. */
export interface Customer {
  id: number;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  wantsOffers: boolean;
  photoUrl: string | null;
  blocked: boolean;
  tokenVersion: number;
}

/** What the website is allowed to see about the logged-in shopper. */
export interface PublicCustomer {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  wantsOffers: boolean;
  photoUrl: string | null;
}

/** One row of the customers table, exactly as MySQL gives it back. */
interface CustomerRow {
  id: number;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  wants_offers: number; // MySQL BOOLEAN comes back as 0 or 1
  photo_url: string | null;
  blocked: number;
  token_version: number;
  deleted_at: Date | null;
}

const fromRow = (row: CustomerRow): Customer => ({
  id: Number(row.id),
  firstName: row.first_name,
  lastName: row.last_name,
  phone: row.phone,
  email: row.email,
  wantsOffers: Boolean(row.wants_offers),
  photoUrl: row.photo_url,
  blocked: Boolean(row.blocked),
  tokenVersion: row.token_version,
});

/** Everything about the customers table lives here. Other modules ask this service. */
@Injectable()
export class CustomersService {
  constructor(@Inject(MYSQL) private readonly db: Knex) {}

  async findById(id: number): Promise<Customer | undefined> {
    const row = await this.db<CustomerRow>('customers').where({ id }).whereNull('deleted_at').first();
    return row && fromRow(row);
  }

  async findByPhone(phone: string): Promise<Customer | undefined> {
    const row = await this.db<CustomerRow>('customers').where({ phone }).first();
    return row && fromRow(row);
  }

  async findByEmail(email: string): Promise<Customer | undefined> {
    const row = await this.db<CustomerRow>('customers').where({ email: email.toLowerCase() }).first();
    return row && fromRow(row);
  }

  async create(input: { firstName: string; lastName: string; phone: string; email: string }): Promise<Customer> {
    try {
      const [id] = await this.db('customers').insert({
        first_name: input.firstName,
        last_name: input.lastName,
        phone: input.phone,
        email: input.email.toLowerCase(),
      });
      const created = await this.findById(Number(id));
      if (!created) throw new Error('Customer vanished right after insert');
      return created;
    } catch (error) {
      // Two sign-ups with the same phone or email at the same moment: the UNIQUE index stops the second.
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
        const field = String((error as { sqlMessage?: string }).sqlMessage).includes('email') ? 'email' : 'phone';
        throw new ConflictException(takenError(field));
      }
      throw error;
    }
  }

  toPublic(customer: Customer): PublicCustomer {
    return {
      id: customer.id,
      firstName: customer.firstName ?? '',
      lastName: customer.lastName ?? '',
      phone: customer.phone ?? '',
      email: customer.email ?? '',
      wantsOffers: customer.wantsOffers,
      photoUrl: customer.photoUrl,
    };
  }
}

export const takenError = (field: 'phone' | 'email') => ({
  code: field === 'phone' ? 'PHONE_TAKEN' : 'EMAIL_TAKEN',
  field,
  message:
    field === 'phone'
      ? 'This mobile number already has an account. Log in instead.'
      : 'This email already has an account. Log in instead.',
});
