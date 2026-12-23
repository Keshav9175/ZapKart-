import { BadRequestException, ConflictException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Model } from 'mongoose';
import { OtpService } from '../auth/otp.service.js';
import { CartService } from '../cart/cart.service.js';
import { CustomersService, type Customer, type PublicCustomer } from '../customers/customers.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import { MailService } from '../mail/mail.service.js';
import { Review } from '../reviews/review.schema.js';
import { TicketThread } from '../support/ticket-thread.schema.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type { ContactCodeInput, ContactInput, ProfileInput } from './account.schemas.js';

/** Shown wherever the shopper's name was: old orders, tickets, coupon uses. */
const GONE = { first_name: 'Deleted', last_name: 'shopper' };
const GONE_NAME = 'Deleted shopper';

const usedByOther = (field: 'phone' | 'email') => new ConflictException({
  code: field === 'phone' ? 'PHONE_TAKEN' : 'EMAIL_TAKEN', field,
  message: field === 'phone' ? 'Another account already uses this mobile number.' : 'Another account already uses this email.',
});

/** What a shopper can do with their own account: change the details, or delete it. */
@Injectable()
export class AccountService {
  private readonly logger = new Logger('Account');

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectModel(TicketThread.name) private readonly threads: Model<TicketThread>,
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
    private readonly customers: CustomersService,
    private readonly otp: OtpService,
    private readonly cart: CartService,
    private readonly mail: MailService,
    private readonly uploads: UploadsService,
  ) {}

  async update(customerId: number, body: ProfileInput): Promise<PublicCustomer> {
    await this.db('customers').where({ id: customerId }).whereNull('deleted_at').update({
      ...(body.firstName !== undefined && { first_name: body.firstName }),
      ...(body.lastName !== undefined && { last_name: body.lastName }),
      ...(body.wantsOffers !== undefined && { wants_offers: body.wantsOffers }),
    });
    return this.customers.toPublic(await this.mine(customerId));
  }

  /** A new profile photo, or null to take it off. The old one is deleted. */
  async setPhoto(customerId: number, bytes: Buffer | null): Promise<PublicCustomer> {
    const { photoUrl } = await this.mine(customerId);
    await this.uploads.changeAvatar(photoUrl, bytes, async (url) => {
      await this.db('customers').where({ id: customerId }).whereNull('deleted_at').update({ photo_url: url });
    });
    return this.customers.toPublic(await this.mine(customerId));
  }

  /* ============================================== a new number or email */

  async sendCode(customerId: number, body: ContactInput) {
    const { customer, field, value } = await this.check(customerId, body);
    // A new email proves itself. For a new number (no SMS here) the account's email says yes.
    const to = field === 'email' ? value : customer.email;
    if (!to) throw new BadRequestException({ code: 'NO_EMAIL', message: 'Add an email to your account first.' });
    return this.otp.send(to, { key: this.key(customerId, field, value), what: field === 'email' ? 'code to change your email' : 'code to change your mobile number' });
  }

  async changeContact(customerId: number, body: ContactCodeInput): Promise<PublicCustomer> {
    const { customer, field, value } = await this.check(customerId, body);
    await this.otp.check(this.key(customerId, field, value), body.code);
    try {
      await this.db('customers').where({ id: customerId }).whereNull('deleted_at').update({ [field]: value });
    } catch (error) {
      // Someone else took it since the code was sent: the unique index says no
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw usedByOther(field);
      throw error;
    }
    if (field === 'email' && customer.email) {
      // If it wasn't really them, the old email is the only place they would hear about it
      this.mail.sendEmailChanged(customer.email).catch((e: Error) => this.logger.warn(`Note to the old email was not sent: ${e.message}`));
    }
    return this.customers.toPublic(await this.mine(customerId));
  }

  /** The code belongs to this shopper AND this exact new value: a login code, or a code for another number, never works here. */
  private key(customerId: number, field: 'phone' | 'email', value: string) {
    return `change-${field}:${customerId}:${value}`;
  }

  private async check(customerId: number, body: ContactInput) {
    const customer = await this.mine(customerId);
    const field = body.phone ? 'phone' as const : 'email' as const;
    const value = (body.phone ?? body.email)!;
    if (customer[field] === value) {
      throw new BadRequestException({ code: 'SAME', field, message: field === 'phone' ? 'This is your number already' : 'This is your email already' });
    }
    const other = field === 'phone' ? await this.customers.findByPhone(value) : await this.customers.findByEmail(value);
    if (other) throw usedByOther(field);
    return { customer, field, value };
  }

  private async mine(customerId: number): Promise<Customer> {
    const customer = await this.customers.findById(customerId);
    if (!customer) throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    return customer;
  }

  /* ================================================= deleting the account */

  /**
   * Orders, refunds and payouts must still add up, so those rows stay. Everything about the PERSON goes.
   * The MongoDB part runs before MySQL commits: if it fails, nothing in MySQL changed and the shopper can simply
   * try again (each step gives the same result when it runs twice).
   */
  async remove(customerId: number): Promise<void> {
    const { photos, avatar } = await this.db.transaction(async (trx) => {
      // Locked: a new order takes this lock too, so none can slip in while we look
      const row = await trx('customers').where({ id: customerId }).whereNull('deleted_at').forUpdate().first<{ email: string | null; photo_url: string | null } | undefined>('email', 'photo_url');
      if (!row) throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });

      const active = await trx('orders').where({ customer_id: customerId }).whereNotIn('status', ['delivered', 'cancelled']).first('id');
      if (active) throw new ConflictException({ code: 'ORDER_ACTIVE', message: 'You have an order on its way. Try again after it arrives.' });
      const waiting = await trx('refunds as f').join('orders as o', 'o.id', 'f.order_id').where({ 'o.customer_id': customerId, 'f.state': 'waiting' }).first('f.id');
      if (waiting) throw new ConflictException({ code: 'REFUND_WAITING', message: 'We’re still checking a refund for you. Try again after you get an answer.' });

      const orderIds = await trx('orders').where({ customer_id: customerId }).pluck<number[]>('id');
      const ticketIds = (await trx('tickets').where({ customer_id: customerId }).pluck<number[]>('id')).map(Number);
      const now = new Date();

      await trx('customers').where({ id: customerId }).update({
        ...GONE, phone: null, email: null, photo_url: null, wants_offers: false, deleted_at: now, token_version: trx.raw('token_version + 1'),
      });
      await trx('refresh_tokens').where({ subject_type: 'customer', subject_id: customerId }).delete();
      await trx('customer_addresses').where({ customer_id: customerId }).delete();
      await trx('orders').where({ customer_id: customerId }).update({
        note: null,
        // The PIN code stays: it says which area the store delivered to, not who lives there
        address: trx.raw("JSON_OBJECT('label', 'Removed', 'line', 'Address removed', 'pincode', JSON_UNQUOTE(JSON_EXTRACT(address, '$.pincode')), 'receiver', ?, 'phone', '')", [GONE_NAME]),
      });
      if (orderIds.length) await trx('refunds').whereIn('order_id', orderIds).update({ upi: null });
      await trx('tickets').where({ customer_id: customerId }).update({ upi: null, waiting_since: null });
      await trx('tickets').where({ customer_id: customerId }).whereNot('status', 'solved').update({ status: 'solved', solved_at: now });

      const found = await this.emptyThreads(ticketIds);
      await this.reviews.updateMany({ customerId }, { $set: { name: 'ZapKart shopper' } });
      await this.cart.forget(customerId);
      if (row.email) await this.otp.forget(row.email);
      return { photos: found, avatar: row.photo_url };
    });
    // Last, because files can't be rolled back
    await this.uploads.remove('tickets', photos);
    if (avatar) await this.uploads.removeQuietly(avatar);
    this.logger.log(`Shopper ${customerId} deleted their account`);
  }

  /** Takes the shopper's words, photos and name out of their support conversations. Gives back the photos' addresses. */
  private async emptyThreads(ticketIds: number[]): Promise<string[]> {
    if (!ticketIds.length) return [];
    const docs = await this.threads.find({ ticketId: { $in: ticketIds } }).lean<{ messages: { from: string; photos: string[] }[] }[]>();
    await this.threads.updateMany(
      { ticketId: { $in: ticketIds } },
      { $set: { 'messages.$[m].text': 'Removed: the shopper deleted their account.', 'messages.$[m].photos': [], 'messages.$[m].byName': GONE_NAME, 'events.$[e].byName': GONE_NAME } },
      { arrayFilters: [{ 'm.from': 'shopper' }, { 'e.label': { $in: ['Ticket sent', 'Opened again by the shopper'] } }] },
    );
    return docs.flatMap((d) => d.messages.filter((m) => m.from === 'shopper').flatMap((m) => m.photos ?? []));
  }
}
