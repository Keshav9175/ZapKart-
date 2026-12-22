import { createParamDecorator, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { TokensService } from './tokens.service.js';

type AuthedRequest = Request & { customerId?: number };

/**
 * Put @UseGuards(CustomerAuthGuard) on a route that needs a logged-in shopper.
 * It reads "Authorization: Bearer <access token>", checks it, and remembers the customer id.
 */
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException({ code: 'NO_TOKEN', message: 'Please log in.' });

    const payload = await this.tokens.verifyAccess(token, 'customer'); // a staff token is refused here
    await this.tokens.checkCustomer(payload); // deleted, or logged out everywhere, since the token was made
    request.customerId = Number(payload.sub);
    return true;
  }
}

/** In a guarded route: @CustomerId() id: number gives the logged-in shopper's id. */
export const CustomerId = createParamDecorator((_: unknown, context: ExecutionContext) => {
  return context.switchToHttp().getRequest<AuthedRequest>().customerId;
});
