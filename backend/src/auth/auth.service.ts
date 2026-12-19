import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { CustomersService, takenError, type Customer, type PublicCustomer } from '../customers/customers.service.js';
import type { RequestCodeBody, VerifyCodeBody } from './auth.schemas.js';
import { OtpService } from './otp.service.js';
import { TokensService } from './tokens.service.js';

export interface Session {
  accessToken: string;
  refreshToken: string; // goes into the cookie, never into the JSON
  customer: PublicCustomer;
}

/** The login and sign-up steps. Each table/collection is reached through its own service. */
@Injectable()
export class AuthService {
  constructor(
    private readonly customers: CustomersService,
    private readonly otp: OtpService,
    private readonly tokens: TokensService,
  ) {}

  /** Step 1: check the details, then email a code. */
  async requestCode(body: RequestCodeBody) {
    if (body.mode === 'login') {
      // Logging in with the mobile number works too: the code still goes to that account's email.
      const customer = await this.findForLogin(body);
      return this.otp.send(this.emailOf(customer));
    }
    // Sign up: the number and the email must both be new.
    if (await this.customers.findByPhone(body.phone)) throw new ConflictException(takenError('phone'));
    if (await this.customers.findByEmail(body.email)) throw new ConflictException(takenError('email'));
    return this.otp.send(body.email);
  }

  /** Step 2: check the code, then log in (or create the account first). */
  async verifyCode(body: VerifyCodeBody): Promise<Session> {
    if (body.mode === 'login') {
      const customer = await this.findForLogin(body);
      await this.otp.check(this.emailOf(customer), body.code);
      return this.startSession(customer);
    }
    await this.otp.check(body.email, body.code);
    const customer = await this.customers.create({ firstName: body.firstName, lastName: body.lastName, phone: body.phone, email: body.email });
    return this.startSession(customer);
  }

  /** Swap the refresh cookie for a new pair of tokens (keeps the shopper logged in after a page reload). */
  async refresh(refreshToken: string | undefined): Promise<Session> {
    const customerId = await this.tokens.useRefreshToken(refreshToken, 'customer');
    const customer = await this.customers.findById(customerId);
    if (!customer) throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    return this.startSession(customer);
  }

  logOut(refreshToken: string | undefined) {
    return this.tokens.revoke(refreshToken);
  }

  async me(customerId: number): Promise<PublicCustomer> {
    const customer = await this.customers.findById(customerId);
    if (!customer) throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    return this.customers.toPublic(customer);
  }

  private async startSession(customer: Customer): Promise<Session> {
    const { accessToken, refreshToken } = await this.tokens.issue({ type: 'customer', id: customer.id, tokenVersion: customer.tokenVersion });
    return { accessToken, refreshToken, customer: this.customers.toPublic(customer) };
  }

  private async findForLogin(body: { phone?: string; email?: string }): Promise<Customer> {
    const customer = body.phone ? await this.customers.findByPhone(body.phone) : await this.customers.findByEmail(body.email!);
    if (!customer) {
      throw new NotFoundException({
        code: 'NO_ACCOUNT',
        field: 'contact',
        message: body.phone
          ? 'There is no account with this mobile number. Sign up first.'
          : 'There is no account with this email. Sign up first.',
      });
    }
    return customer;
  }

  /** Where the login code goes. Every account made by sign-up has an email. */
  private emailOf(customer: Customer): string {
    if (!customer.email) {
      throw new NotFoundException({ code: 'NO_EMAIL', field: 'contact', message: 'This account has no email. Contact support.' });
    }
    return customer.email;
  }
}
