import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hash, verify } from '@node-rs/argon2';
import type { Knex } from 'knex';
import { AccessService, type StaffPrincipal } from '../access/access.service.js';
import { permissionIds } from '../access/permissions.js';
import { TokensService } from '../auth/tokens.service.js';
import type { Env } from '../config/env.js';
import { MYSQL } from '../database/mysql.provider.js';
import { MailService } from '../mail/mail.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type { UpdateProfileBody } from './staff.schemas.js';
import { newLinkToken, sha256, StaffService } from './staff.service.js';

const RESET_MINUTES = 60;

export interface StaffSession {
  accessToken: string;
  refreshToken: string;
  me: Awaited<ReturnType<StaffAuthService['me']>>;
}

const wrongLogin = () => new UnauthorizedException({ code: 'WRONG_LOGIN', message: 'Wrong email or password.' });
const linkExpired = () => new BadRequestException({ code: 'LINK_EXPIRED', message: 'This link has expired or was already used. Ask for a new one.' });

/** Staff login with email + password. Passwords are only ever stored as argon2id hashes. */
@Injectable()
export class StaffAuthService {
  private readonly logger = new Logger('StaffAuth');
  /** Checked when the email is unknown, so a wrong email takes as long as a wrong password (no hint who has an account). */
  private readonly dummyHash = hash('not-a-real-password-just-for-timing');

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly tokens: TokensService,
    private readonly access: AccessService,
    private readonly staff: StaffService,
    private readonly mail: MailService,
    private readonly uploads: UploadsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async login(email: string, password: string): Promise<StaffSession> {
    const row = await this.db('staff').where({ email }).first<{ id: number; password_hash: string | null; status: string } | undefined>('id', 'password_hash', 'status');
    if (!row?.password_hash) {
      await verify(await this.dummyHash, password).catch(() => false);
      throw wrongLogin();
    }
    if (!(await verify(row.password_hash, password))) throw wrongLogin();
    // Only after the right password: say the account is off (a stranger never learns this).
    if (row.status !== 'active') throw new ForbiddenException({ code: 'ACCESS_OFF', message: 'Your access is turned off. Ask your manager.' });
    return this.startSession(Number(row.id));
  }

  async refresh(refreshToken: string | undefined): Promise<StaffSession> {
    const id = await this.tokens.useRefreshToken(refreshToken, 'staff');
    return this.startSession(id);
  }

  logout(refreshToken: string | undefined) {
    return this.tokens.revoke(refreshToken);
  }

  /** The logged-in person with their role, permissions and stores: what the admin panel needs to draw itself. */
  async me(staff: StaffPrincipal) {
    return {
      staff: await this.staff.get(staff.id, { ...staff, role: { ...staff.role, scope: 'all' } }), // always allowed to see yourself
      permissions: permissionIds.filter((p) => staff.permissions.has(p)),
    };
  }

  async updateProfile(staff: StaffPrincipal, body: UpdateProfileBody) {
    const row: Record<string, unknown> = {};
    if (body.name !== undefined) row.name = body.name;
    if (body.phone !== undefined) row.phone = body.phone;
    if (body.onShift !== undefined) row.on_shift = body.onShift;
    await this.db('staff').where({ id: staff.id }).update(row);
    return this.me({ ...staff, name: body.name ?? staff.name });
  }

  /** A new profile photo, or null to take it off. The old one is deleted. */
  async setPhoto(staff: StaffPrincipal, bytes: Buffer | null) {
    const row = await this.db('staff').where({ id: staff.id }).first<{ photo_url: string | null }>('photo_url');
    await this.uploads.changeAvatar(row.photo_url, bytes, async (url) => { await this.db('staff').where({ id: staff.id }).update({ photo_url: url }); });
    return this.me(staff);
  }

  /** Always answers the same, whether the email has an account or not. */
  async forgotPassword(email: string): Promise<void> {
    const row = await this.db('staff').where({ email, status: 'active' }).whereNotNull('password_hash').first<{ id: number; name: string } | undefined>('id', 'name');
    if (!row) return;
    const { token, hash: tokenHash } = newLinkToken();
    await this.db('staff').where({ id: row.id }).update({ reset_token_hash: tokenHash, reset_expires_at: new Date(Date.now() + RESET_MINUTES * 60_000) });
    const link = `${this.config.get('ADMIN_URL', { infer: true })}/reset-password?token=${token}`;
    if (this.config.get('NODE_ENV', { infer: true }) === 'development') this.logger.warn(`Reset link for ${email}: ${link}`);
    await this.mail.sendPasswordReset(email, row.name, link).catch((error: Error) => this.logger.error(`Reset email to ${email} failed: ${error.message}`));
  }

  /** "Forgot password" link → new password. Every old login ends. */
  async resetPassword(token: string, password: string): Promise<void> {
    const row = await this.db('staff')
      .where({ reset_token_hash: sha256(token), status: 'active' })
      .where('reset_expires_at', '>', new Date())
      .first<{ id: number } | undefined>('id');
    if (!row) throw linkExpired();
    await this.setPassword(Number(row.id), password, { reset_token_hash: null, reset_expires_at: null });
  }

  /** Invite link → first password. The account becomes active. */
  async acceptInvite(token: string, password: string): Promise<void> {
    const row = await this.db('staff')
      .where({ invite_token_hash: sha256(token), status: 'invited' })
      .where('invite_expires_at', '>', new Date())
      .first<{ id: number } | undefined>('id');
    if (!row) throw linkExpired();
    await this.setPassword(Number(row.id), password, { status: 'active', invite_token_hash: null, invite_expires_at: null });
  }

  /** Logged in: change the password. Other devices are logged out; this one gets a fresh session. */
  async changePassword(staff: StaffPrincipal, currentPassword: string, newPassword: string): Promise<StaffSession> {
    const row = await this.db('staff').where({ id: staff.id }).first<{ password_hash: string }>('password_hash');
    if (!(await verify(row.password_hash, currentPassword))) {
      throw new BadRequestException({ code: 'WRONG_PASSWORD', field: 'currentPassword', message: 'Your current password is not right.' });
    }
    await this.setPassword(staff.id, newPassword, {});
    return this.startSession(staff.id);
  }

  private async setPassword(id: number, password: string, extra: Record<string, unknown>) {
    await this.db('staff').where({ id }).update({ ...extra, password_hash: await hash(password), token_version: this.db.raw('token_version + 1') });
    await this.tokens.revokeAll('staff', id);
  }

  private async startSession(staffId: number): Promise<StaffSession> {
    const staff = await this.access.loadPrincipal(staffId);
    if (!staff || staff.status !== 'active') {
      await this.tokens.revokeAll('staff', staffId);
      throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    }
    const { accessToken, refreshToken } = await this.tokens.issue({ type: 'staff', id: staff.id, tokenVersion: staff.tokenVersion });
    return { accessToken, refreshToken, me: await this.me(staff) };
  }
}
