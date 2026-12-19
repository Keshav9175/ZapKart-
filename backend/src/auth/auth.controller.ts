import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { ZodPipe } from '../common/zod.pipe.js';
import type { Env } from '../config/env.js';
import { requestCodeSchema, verifyCodeSchema, type RequestCodeBody, type VerifyCodeBody } from './auth.schemas.js';
import { AuthService, type Session } from './auth.service.js';
import { CustomerAuthGuard, CustomerId } from './customer-auth.guard.js';
import { REFRESH_TOKEN_DAYS } from './tokens.service.js';

const REFRESH_COOKIE = 'zk_refresh';

/**
 * Shopper login. All addresses start with /api/v1/auth.
 *   POST otp/request  → send a code
 *   POST otp/verify   → check it, log in, set the refresh cookie
 *   POST refresh      → new access token from the cookie (after a page reload)
 *   POST logout       → cancel the cookie
 *   GET  me           → who is logged in (needs the access token)
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('otp/request')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) // at most 10 per minute from one address
  requestCode(@Body(new ZodPipe(requestCodeSchema)) body: RequestCodeBody) {
    return this.auth.requestCode(body);
  }

  @Post('otp/verify')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async verifyCode(@Body(new ZodPipe(verifyCodeSchema)) body: VerifyCodeBody, @Res({ passthrough: true }) res: Response) {
    return this.sendSession(res, await this.auth.verifyCode(body));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.sendSession(res, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]));
  }

  @Post('logout')
  @HttpCode(204)
  async logOut(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logOut(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(CustomerAuthGuard)
  async me(@CustomerId() customerId: number) {
    return { customer: await this.auth.me(customerId) };
  }

  /** The refresh token goes into a cookie; only the access token and the shopper go into the JSON. */
  private sendSession(res: Response, { refreshToken, accessToken, customer }: Session) {
    res.cookie(REFRESH_COOKIE, refreshToken, { ...this.cookieOptions(), maxAge: REFRESH_TOKEN_DAYS * 86_400_000 });
    return { accessToken, customer };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true, // JavaScript in the page can't read it, so a bad script can't steal it
      sameSite: 'lax', // only sent from our own sites
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production', // HTTPS only on AWS
      path: '/api/v1/auth', // only sent to the login addresses, not to every request
    };
  }
}
