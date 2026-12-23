import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Patch, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, CurrentStaff } from '../access/staff-auth.guard.js';
import { REFRESH_TOKEN_DAYS } from '../auth/tokens.service.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import type { Env } from '../config/env.js';
import { MAX_AVATAR_BYTES } from '../uploads/uploads.service.js';
import { StaffAuthService, type StaffSession } from './staff-auth.service.js';
import {
  changePasswordSchema, forgotPasswordSchema, loginSchema, meSchema, setPasswordSchema, staffSessionSchema, updateProfileSchema,
  type UpdateProfileBody,
} from './staff.schemas.js';
import type { z } from 'zod';

/** Staff have their own cookie, only sent to the staff login addresses. */
const STAFF_COOKIE = 'zk_staff';

/**
 * Admin panel login. All addresses start with /api/v1/admin/auth.
 *   POST login / refresh / logout
 *   GET  me, PATCH me, POST/DELETE me/photo, POST password
 *   POST forgot-password → reset-password, and accept-invite
 */
@ApiTags('Admin: login')
@Controller('admin/auth')
export class StaffAuthController {
  constructor(
    private readonly auth: StaffAuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Log in with email and password', description: 'Sets the httpOnly refresh cookie "zk_staff".' })
  @ApiBodyFrom(loginSchema)
  @ApiOk(staffSessionSchema, 'Logged in')
  @ApiErrors(
    [400, 'INVALID_INPUT'],
    [401, 'WRONG_LOGIN: the email or the password is wrong (it never says which)'],
    [403, 'ACCESS_OFF: right password, but access was turned off'],
    [429, 'TOO_MANY_REQUESTS: more than 10 tries a minute'],
  )
  async login(@Body(new ZodPipe(loginSchema)) body: z.infer<typeof loginSchema>, @Res({ passthrough: true }) res: Response) {
    return this.send(res, await this.auth.login(body.email, body.password));
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Get a new access token', description: 'Uses the "zk_staff" cookie and replaces it with a new one.' })
  @ApiOk(staffSessionSchema)
  @ApiErrors([401, 'NO_SESSION'])
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.send(res, await this.auth.refresh(req.cookies?.[STAFF_COOKIE]));
  }

  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'Log out on this device' })
  @ApiNoContent()
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[STAFF_COOKIE]);
    res.clearCookie(STAFF_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @AdminRoute()
  @ApiOperation({ summary: 'Who is logged in', description: 'With role, stores and permissions: what the admin panel needs to draw itself.' })
  @ApiOk(meSchema)
  me(@CurrentStaff() staff: StaffPrincipal) {
    return this.auth.me(staff);
  }

  @Patch('me')
  @AdminRoute()
  @ApiOperation({ summary: 'Change my name, phone or "on shift"' })
  @ApiBodyFrom(updateProfileSchema)
  @ApiOk(meSchema)
  @ApiErrors([400, 'INVALID_INPUT'])
  updateMe(@Body(new ZodPipe(updateProfileSchema)) body: UpdateProfileBody, @CurrentStaff() staff: StaffPrincipal) {
    return this.auth.updateProfile(staff, body);
  }

  @Post('me/photo')
  @HttpCode(200)
  @AdminRoute()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 0 } }))
  @ApiOperation({ summary: 'Upload my profile photo', description: 'Form data with one file in the field "photo": JPG, PNG or WebP, up to 100 KB. The admin panel makes it 256 x 256 first. Replaces the old photo.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['photo'], properties: { photo: { type: 'string', format: 'binary' } } } })
  @ApiOk(meSchema)
  @ApiErrors([400, 'NOT_A_PHOTO; NO_FILE'], [413, 'TOO_LARGE: over 100 KB'])
  setPhoto(@UploadedFile() file: { buffer: Buffer } | undefined, @CurrentStaff() staff: StaffPrincipal) {
    if (!file) throw new BadRequestException({ code: 'NO_FILE', field: 'photo', message: 'Choose a photo.' });
    return this.auth.setPhoto(staff, file.buffer);
  }

  @Delete('me/photo')
  @AdminRoute()
  @ApiOperation({ summary: 'Take off my profile photo' })
  @ApiOk(meSchema)
  removePhoto(@CurrentStaff() staff: StaffPrincipal) {
    return this.auth.setPhoto(staff, null);
  }

  @Post('password')
  @HttpCode(200)
  @AdminRoute()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Change my password', description: 'Logs out every other device. This device gets a new session.' })
  @ApiBodyFrom(changePasswordSchema)
  @ApiOk(staffSessionSchema)
  @ApiErrors([400, 'INVALID_INPUT; WRONG_PASSWORD (field currentPassword)'])
  async changePassword(
    @Body(new ZodPipe(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>,
    @CurrentStaff() staff: StaffPrincipal,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.auth.changePassword(staff, body.currentPassword, body.newPassword));
  }

  @Post('forgot-password')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Email a "reset password" link',
    description: 'Always answers 204, whether the email has an account or not, so nobody can find out who works here. The link works for 1 hour.',
  })
  @ApiBodyFrom(forgotPasswordSchema)
  @ApiNoContent('If the email belongs to an active account, a link was sent')
  @ApiErrors([400, 'INVALID_INPUT'], [429, 'TOO_MANY_REQUESTS: more than 5 a minute'])
  forgotPassword(@Body(new ZodPipe(forgotPasswordSchema)) body: z.infer<typeof forgotPasswordSchema>) {
    return this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Set a new password from the email link', description: 'Logs out every device. Log in again afterwards.' })
  @ApiBodyFrom(setPasswordSchema)
  @ApiNoContent('Password changed')
  @ApiErrors([400, 'INVALID_INPUT; LINK_EXPIRED: wrong, used or older than 1 hour'])
  resetPassword(@Body(new ZodPipe(setPasswordSchema)) body: z.infer<typeof setPasswordSchema>) {
    return this.auth.resetPassword(body.token, body.password);
  }

  @Post('accept-invite')
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Set the first password from the invite link', description: 'The account becomes active. Log in afterwards.' })
  @ApiBodyFrom(setPasswordSchema)
  @ApiNoContent('Password set')
  @ApiErrors([400, 'INVALID_INPUT; LINK_EXPIRED: wrong, used, or older than 7 days'])
  acceptInvite(@Body(new ZodPipe(setPasswordSchema)) body: z.infer<typeof setPasswordSchema>) {
    return this.auth.acceptInvite(body.token, body.password);
  }

  private send(res: Response, { refreshToken, accessToken, me }: StaffSession) {
    res.cookie(STAFF_COOKIE, refreshToken, { ...this.cookieOptions(), maxAge: REFRESH_TOKEN_DAYS * 86_400_000 });
    return { accessToken, me };
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      path: '/api/v1/admin/auth', // never sent to shopper routes, nor to other admin routes
    };
  }
}
