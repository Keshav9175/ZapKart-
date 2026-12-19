import {
  applyDecorators, createParamDecorator, ForbiddenException, Injectable, Logger, SetMetadata, UnauthorizedException, UseGuards,
  type CanActivate, type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { ApiErrors } from '../common/openapi.js';
import { TokensService } from '../auth/tokens.service.js';
import { AccessService, type StaffPrincipal } from './access.service.js';
import type { Permission } from './permissions.js';

type StaffRequest = Request & { staff?: StaffPrincipal };
const PERMISSIONS = Symbol('permissions');

/**
 * Runs before every admin route:
 * 1. The "Authorization: Bearer <token>" header holds a valid STAFF token (a shopper token is refused).
 * 2. The person still exists, is active, and the token is from their current token version
 *    (turning someone off, or a password change, ends every old token at once).
 * 3. They have every permission the route asks for with @Can(...).
 */
@Injectable()
export class StaffAuthGuard implements CanActivate {
  private readonly logger = new Logger('StaffAuth');

  constructor(
    private readonly tokens: TokensService,
    private readonly access: AccessService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException({ code: 'NO_TOKEN', message: 'Please log in.' });

    const payload = await this.tokens.verifyAccess(token, 'staff');
    const staff = await this.access.loadPrincipal(Number(payload.sub));
    if (!staff || staff.status !== 'active' || staff.tokenVersion !== payload.tv) {
      throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    }

    const needed = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS, [context.getHandler(), context.getClass()]) ?? [];
    const missing = needed.filter((p) => !staff.permissions.has(p));
    if (missing.length > 0) {
      throw new ForbiddenException({ code: 'NOT_ALLOWED', message: 'Your role does not allow this.', missing });
    }

    request.staff = staff;
    this.access.touchLastSeen(staff.id).catch((error: Error) => this.logger.warn(`last_seen_at: ${error.message}`));
    return true;
  }
}

/** The permissions a route needs, all of them: @Can('orders.view', 'orders.pack'). */
export const Can = (...permissions: Permission[]) => SetMetadata(PERMISSIONS, permissions);

/** Marks a controller (or route) as admin-only, and adds the login button and the 401/403 answers to the docs. */
export const AdminRoute = () =>
  applyDecorators(
    UseGuards(StaffAuthGuard),
    ApiBearerAuth('staff'),
    ApiErrors(
      [401, 'NO_TOKEN, TOKEN_EXPIRED, WRONG_TOKEN, NO_SESSION: log in as staff (or refresh) first'],
      [403, 'NOT_ALLOWED: the role lacks a permission this route needs (listed in "missing")'],
    ),
  );

/** In an admin route: @CurrentStaff() staff: StaffPrincipal. */
export const CurrentStaff = createParamDecorator((_: unknown, context: ExecutionContext) => {
  return context.switchToHttp().getRequest<StaffRequest>().staff;
});
