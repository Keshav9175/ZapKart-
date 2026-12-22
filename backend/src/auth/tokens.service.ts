import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import type { Knex } from 'knex';
import { MYSQL } from '../database/mysql.provider.js';

export const ACCESS_TOKEN_SECONDS = 15 * 60; // short: sent with every request
export const REFRESH_TOKEN_DAYS = 30; // long: kept in a cookie JavaScript can't read
/** A token used again within this time is two tabs refreshing at once, not a thief. */
const RACE_GRACE_MS = 10_000;

/** Who a token belongs to: a shopper (website) or a staff member (admin panel). */
export type SubjectType = 'customer' | 'staff';

/** What is inside the access token. */
export interface AccessPayload {
  sub: string; // the customer or staff id
  typ: SubjectType; // a shopper token never works on admin routes, and the other way round
  tv: number; // token_version: raising it in MySQL logs the person out everywhere
}

/** The person a new pair of tokens is for. */
export interface Subject {
  type: SubjectType;
  id: number;
  tokenVersion: number;
}

interface RefreshRow {
  id: number;
  subject_type: 'customer' | 'staff';
  subject_id: number;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * Two keys after logging in:
 * - access token (JWT, 15 min): proves who you are on each request.
 * - refresh token (random, 30 days, cookie): gets a new access token. Saved in MySQL only as a hash,
 *   swapped for a new one on every use (rotation), and deleted at once on log out.
 *   A swapped token keeps its row (with revoked_at) for a while, so a copied old token can be spotted.
 */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(MYSQL) private readonly db: Knex,
  ) {}

  async issue(subject: Subject): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: AccessPayload = { sub: String(subject.id), typ: subject.type, tv: subject.tokenVersion };
    const accessToken = await this.jwt.signAsync(payload, { expiresIn: ACCESS_TOKEN_SECONDS });

    const refreshToken = randomBytes(32).toString('base64url');
    await this.db('refresh_tokens').insert({
      subject_type: subject.type,
      subject_id: subject.id,
      token_hash: sha256(refreshToken),
      expires_at: new Date(Date.now() + REFRESH_TOKEN_DAYS * 86_400_000),
    });
    return { accessToken, refreshToken };
  }

  /** Uses up a refresh token and returns whose it was. The caller then issues a new pair. */
  async useRefreshToken(token: string | undefined, type: SubjectType): Promise<number> {
    if (!token) throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in.' });

    const row = await this.db<RefreshRow>('refresh_tokens')
      .where({ token_hash: sha256(token), subject_type: type })
      .first();
    if (!row || row.expires_at.getTime() <= Date.now()) {
      throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    }

    if (row.revoked_at) {
      if (Date.now() - row.revoked_at.getTime() < RACE_GRACE_MS) {
        // Another tab swapped this token a moment ago. The browser already has the new cookie.
        throw new UnauthorizedException({ code: 'REFRESH_RACE', message: 'Try again.' });
      }
      // An old, already-used token came back: someone may have copied it. Log this person out everywhere.
      await this.revokeAll(type, Number(row.subject_id));
      throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
    }

    // Revoke it. "whereNull" makes sure only one of two requests at the same moment wins.
    const changed = await this.db('refresh_tokens').where({ id: row.id }).whereNull('revoked_at').update({ revoked_at: new Date() });
    if (changed !== 1) throw new UnauthorizedException({ code: 'REFRESH_RACE', message: 'Try again.' });

    return Number(row.subject_id);
  }

  /** Log out on this device: delete the row, so the cookie is simply unknown afterwards. */
  async revoke(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.db('refresh_tokens').where({ token_hash: sha256(token) }).delete();
  }

  /** Log out everywhere (also used when a stolen token is spotted). */
  async revokeAll(type: SubjectType, id: number): Promise<void> {
    await this.db('refresh_tokens').where({ subject_type: type, subject_id: id }).delete();
  }

  /** Checks the signature, the expiry and that the token is for the right kind of person. */
  async verifyAccess(token: string, type: SubjectType): Promise<AccessPayload> {
    let payload: AccessPayload;
    try {
      // HS256 only: a token signed any other way is refused.
      payload = await this.jwt.verifyAsync<AccessPayload>(token, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException({ code: 'TOKEN_EXPIRED', message: 'Please log in again.' });
    }
    if (payload.typ !== type) throw new UnauthorizedException({ code: 'WRONG_TOKEN', message: 'Please log in again.' });
    return payload;
  }

  /** An access token lives 15 minutes by itself. This makes a deleted account stop working at once. */
  async checkCustomer(payload: AccessPayload): Promise<void> {
    const row = await this.db('customers').where({ id: Number(payload.sub) }).whereNull('deleted_at').first<{ token_version: number } | undefined>('token_version');
    if (!row || row.token_version !== payload.tv) throw new UnauthorizedException({ code: 'NO_SESSION', message: 'Please log in again.' });
  }
}
