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
      await this.findForLogin(body.email);
      return this.otp.send(body.email);
    }
    // Sign up: the number and the email must both be new.
    if (await this.customers.findByPhone(body.phone)) throw new ConflictException(takenError('phone'));
    if (await this.customers.findByEmail(body.email)) throw new ConflictException(takenError('email'));
    return this.otp.send(body.email);
  }

  /** Step 2: check the code, then log in (or create the account first). */
  async verifyCode(body: VerifyCodeBody): Promise<Session> {
    if (body.mode === 'login') {
      const customer = await this.findForLogin(body.email);
      await this.otp.check(body.email, body.code);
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

  private async findForLogin(email: string): Promise<Customer> {
    const customer = await this.customers.findByEmail(email);
    if (!customer) throw new NotFoundException({ code: 'NO_ACCOUNT', field: 'email', message: 'There is no account with this email. Sign up first.' });
    return customer;
  }
}
