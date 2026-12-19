import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import type { Env } from '../config/env.js';
import {
  codeSentSchema, meSchema, requestCodeSchema, sessionSchema, verifyCodeSchema, type RequestCodeBody, type VerifyCodeBody,
} from './auth.schemas.js';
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
@ApiTags('Shopper login')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('otp/request')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) // at most 10 per minute from one address
  @ApiOperation({
    summary: 'Send a login code',
    description: 'mode "login": a mobile number OR an email of an existing account. mode "signup": all details. The code always goes to the account\'s email. In development it is also printed in the backend terminal.',
  })
  @ApiBodyFrom(requestCodeSchema)
  @ApiOk(codeSentSchema, 'Code sent')
  @ApiErrors(
    [400, 'INVALID_INPUT: a field is wrong (see "field")'],
    [404, 'NO_ACCOUNT: log in with a number or email that has no account; NO_EMAIL: the account has no email'],
    [409, 'PHONE_TAKEN, EMAIL_TAKEN: sign up with details that already have an account'],
    [429, 'TOO_SOON: a code was sent less than 30 s ago; TOO_MANY_REQUESTS: more than 10 tries a minute'],
    [503, 'CANNOT_SEND: Gmail did not accept the email'],
  )
  requestCode(@Body(new ZodPipe(requestCodeSchema)) body: RequestCodeBody) {
    return this.auth.requestCode(body);
  }

  @Post('otp/verify')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Check the code and log in (or create the account)',
    description: 'Send the same details as /otp/request plus the 6-digit code. Sets the httpOnly refresh cookie "zk_refresh".',
  })
  @ApiBodyFrom(verifyCodeSchema)
  @ApiOk(sessionSchema, 'Logged in')
  @ApiErrors(
    [400, 'INVALID_INPUT; WRONG_CODE; CODE_EXPIRED'],
    [404, 'NO_ACCOUNT'],
    [409, 'PHONE_TAKEN, EMAIL_TAKEN'],
    [429, 'TOO_MANY_TRIES: 5 wrong codes, ask for a new one; TOO_MANY_REQUESTS: more than 20 tries a minute'],
  )
  async verifyCode(@Body(new ZodPipe(verifyCodeSchema)) body: VerifyCodeBody, @Res({ passthrough: true }) res: Response) {
    return this.sendSession(res, await this.auth.verifyCode(body));
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Get a new access token',
    description: 'Uses the "zk_refresh" cookie (sent by the browser by itself). The cookie is replaced with a new one every time.',
  })
  @ApiOk(sessionSchema, 'Still logged in')
  @ApiErrors([401, 'NO_SESSION: no cookie, or it was logged out; REFRESH_RACE: two refreshes at once, try again'])
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.sendSession(res, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]));
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Log out on this device', description: 'Cancels the refresh cookie.' })
  @ApiNoContent('Logged out')
  async logOut(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logOut(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(CustomerAuthGuard)
  @ApiBearerAuth('shopper')
  @ApiOperation({ summary: 'Who is logged in' })
  @ApiOk(meSchema)
  @ApiErrors([401, 'NO_TOKEN, TOKEN_EXPIRED: log in (or refresh) first'])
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
