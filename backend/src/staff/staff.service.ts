import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { createHash, randomBytes } from 'node:crypto';
import { canSeeStore, storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { isPermission, STORE_OWNER, SUPER_ADMIN, type Permission } from '../access/permissions.js';
import { ActivityService } from '../activity/activity.service.js';
import { likeText } from '../common/params.js';
import type { Env } from '../config/env.js';
import { MYSQL } from '../database/mysql.provider.js';
import { MailService } from '../mail/mail.service.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type { InviteStaffBody, ListStaffQuery, StaffView, UpdateStaffBody } from './staff.schemas.js';

export const INVITE_DAYS = 7;
export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
/** A random link token: the email gets the token, MySQL only its hash. */
export const newLinkToken = () => {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: sha256(token) };
};

interface StaffRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  photo_url: string | null;
  status: 'invited' | 'active' | 'off';
  on_shift: number;
  last_seen_at: Date | null;
  partner_id: number | null;
  role_id: number;
  role_slug: string;
  role_name: string;
  scope: 'all' | 'store';
  home: StaffView['role']['home'];
}

interface RoleRow {
  id: number;
  slug: string;
  name: string;
  scope: 'all' | 'store';
}

const notFound = () => new NotFoundException({ code: 'NO_STAFF', message: 'This person does not exist, or is not in your stores.' });

/** Managing admin staff: list, invite, change role, stores or access. */
@Injectable()
export class StaffService {
  private readonly logger = new Logger('Staff');

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
    private readonly mail: MailService,
    private readonly uploads: UploadsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /* ------------------------------------------------------------ reading */

  private base(db: Knex | Knex.Transaction = this.db) {
    return db('staff as s')
      .join('roles as r', 'r.id', 's.role_id')
      .select(
        's.id', 's.name', 's.email', 's.phone', 's.photo_url', 's.status', 's.on_shift', 's.last_seen_at', 's.partner_id',
        'r.id as role_id', 'r.slug as role_slug', 'r.name as role_name', 'r.scope', 'r.home',
      );
  }

  /** Store staff only see people who work at one of their stores. */
  private onlyVisible(query: Knex.QueryBuilder, viewer: StaffPrincipal) {
    const stores = storeLimit(viewer);
    if (stores) query.whereIn('s.id', this.db('staff_stores').select('staff_id').whereIn('store_id', stores.length ? stores : [0]));
  }

  /** Rows → the shape the API sends, with each person's stores (one extra query for all of them). */
  async toViews(rows: StaffRow[]): Promise<StaffView[]> {
    const ids = rows.map((r) => r.id);
    const storeRows = ids.length
      ? await this.db('staff_stores as ss')
          .join('stores as st', 'st.id', 'ss.store_id')
          .whereIn('ss.staff_id', ids)
          .orderBy('st.name')
          .select<{ staff_id: number; id: number; slug: string; name: string }[]>('ss.staff_id', 'st.id', 'st.slug', 'st.name')
      : [];
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      email: row.email,
      phone: row.phone,
      photoUrl: row.photo_url,
      status: row.status,
      onShift: Boolean(row.on_shift),
      lastSeenAt: row.last_seen_at ? row.last_seen_at.toISOString() : null,
      partnerId: row.partner_id === null ? null : Number(row.partner_id),
      role: { id: row.role_id, slug: row.role_slug, name: row.role_name, scope: row.scope, home: row.home },
      stores: storeRows.filter((s) => Number(s.staff_id) === Number(row.id)).map((s) => ({ id: Number(s.id), slug: s.slug, name: s.name })),
    }));
  }

  async list(query: ListStaffQuery, viewer: StaffPrincipal) {
    const rows = this.base();
    this.onlyVisible(rows, viewer);
    if (query.q) rows.where((b) => b.where('s.name', 'like', likeText(query.q!)).orWhere('s.email', 'like', likeText(query.q!)));
    if (query.roleId) rows.where('s.role_id', query.roleId);
    if (query.status) rows.where('s.status', query.status);
    if (query.storeId) rows.whereIn('s.id', this.db('staff_stores').select('staff_id').where({ store_id: query.storeId }));

    const [{ total }] = await rows.clone().clearSelect().count<{ total: number }[]>({ total: 's.id' });
    const page = await rows.orderBy('s.name').limit(query.pageSize).offset((query.page - 1) * query.pageSize);
    return { items: await this.toViews(page), total: Number(total), page: query.page, pageSize: query.pageSize };
  }

  private async findVisible(id: number, viewer: StaffPrincipal, db: Knex | Knex.Transaction = this.db): Promise<StaffRow> {
    const query = this.base(db).where('s.id', id);
    this.onlyVisible(query, viewer);
    const row = await query.first();
    if (!row) throw notFound();
    return row;
  }

  async get(id: number, viewer: StaffPrincipal): Promise<StaffView> {
    const [view] = await this.toViews([await this.findVisible(id, viewer)]);
    return view;
  }

  /* ------------------------------------------------------------ rules */

  /** Permissions of a role, as a list. */
  private async permissionsOf(roleId: number, db: Knex | Knex.Transaction = this.db): Promise<Permission[]> {
    return (await db('role_permissions').where({ role_id: roleId }).pluck<string[]>('permission')).filter(isPermission);
  }

  /**
   * Can the viewer give this role at these stores? Stops people from creating someone more powerful than themselves.
   * Returns the role and the store list to save (empty for roles that see every store).
   */
  private async checkAssignable(viewer: StaffPrincipal, roleId: number, storeIds: number[], db: Knex | Knex.Transaction) {
    const role = await db('roles').where({ id: roleId }).first<RoleRow | undefined>('id', 'slug', 'name', 'scope');
    if (!role) throw new BadRequestException({ code: 'NO_ROLE', field: 'roleId', message: 'This role does not exist.' });
    if (role.slug === STORE_OWNER) {
      throw new ConflictException({ code: 'OWNER_VIA_PARTNER', field: 'roleId', message: 'Store owners get their login when their business is added under Stores.' });
    }

    const isSuper = viewer.role.slug === SUPER_ADMIN;
    if (!isSuper) {
      const tooHigh = (await this.permissionsOf(role.id, db)).filter((p) => !viewer.permissions.has(p));
      if (role.slug === SUPER_ADMIN || tooHigh.length > 0) {
        throw new ForbiddenException({ code: 'ROLE_TOO_HIGH', field: 'roleId', message: 'You can only give roles that can do less than (or the same as) yours.' });
      }
    }

    if (role.scope === 'all') {
      if (viewer.role.scope === 'store') {
        throw new ForbiddenException({ code: 'ROLE_TOO_HIGH', field: 'roleId', message: 'You can only give roles that work in your own stores.' });
      }
      return { role, storeIds: [] as number[] };
    }

    const unique = [...new Set(storeIds)];
    if (unique.length === 0) throw new BadRequestException({ code: 'STORES_NEEDED', field: 'storeIds', message: 'Choose at least one store for this role.' });
    const found = await db('stores').whereIn('id', unique).whereNot('status', 'closed').pluck<number[]>('id');
    if (found.length !== unique.length) throw new BadRequestException({ code: 'NO_STORE', field: 'storeIds', message: 'One of these stores does not exist or is archived.' });
    if (unique.some((storeId) => !canSeeStore(viewer, storeId))) {
      throw new ForbiddenException({ code: 'NOT_YOUR_STORE', field: 'storeIds', message: 'You can only add people to your own stores.' });
    }
    return { role, storeIds: unique };
  }

  /** The viewer may only change people whose role is not above theirs, and who work only in their stores. */
  private async checkCanEdit(target: StaffRow, viewer: StaffPrincipal, db: Knex | Knex.Transaction) {
    if (viewer.role.slug === SUPER_ADMIN) return;
    if (target.role_slug === SUPER_ADMIN) throw new ForbiddenException({ code: 'ROLE_TOO_HIGH', message: 'Only a super admin can change a super admin.' });
    const above = (await this.permissionsOf(target.role_id, db)).some((p) => !viewer.permissions.has(p));
    if (above) throw new ForbiddenException({ code: 'ROLE_TOO_HIGH', message: 'This person can do more than you, so you cannot change them.' });
    if (viewer.role.scope === 'store') {
      const theirStores = await db('staff_stores').where({ staff_id: target.id }).pluck<number[]>('store_id');
      if (theirStores.some((s) => !viewer.storeIds.includes(Number(s)))) {
        throw new ForbiddenException({ code: 'NOT_YOUR_STORE', message: 'This person also works at a store that is not yours.' });
      }
    }
  }

  private async activeSuperAdmins(db: Knex | Knex.Transaction) {
    const [{ n }] = await db('staff as s').join('roles as r', 'r.id', 's.role_id').where({ 'r.slug': SUPER_ADMIN, 's.status': 'active' }).count<{ n: number }[]>({ n: 's.id' });
    return Number(n);
  }

  /* ------------------------------------------------------------ changes */

  async invite(body: InviteStaffBody, viewer: StaffPrincipal): Promise<{ staff: StaffView; inviteSent: boolean }> {
    const { token, hash } = newLinkToken();

    const { id, roleName, storeIds } = await this.db.transaction(async (trx) => {
      const { role, storeIds } = await this.checkAssignable(viewer, body.roleId, body.storeIds, trx);
      if (await trx('staff').where({ email: body.email }).first('id')) {
        throw new ConflictException({ code: 'EMAIL_TAKEN', field: 'email', message: 'Someone on the team already uses this email.' });
      }
      const [id] = await trx('staff').insert({
        name: body.name,
        email: body.email,
        phone: body.phone ?? null,
        role_id: role.id,
        status: 'invited',
        invite_token_hash: hash,
        invite_expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      });
      if (storeIds.length) await trx('staff_stores').insert(storeIds.map((store_id) => ({ staff_id: id, store_id })));
      return { id: Number(id), roleName: role.name, storeIds };
    });

    const inviteSent = await this.sendInvite(body.email, body.name, viewer.name, token);
    await this.activity.log({
      by: viewer, area: 'staff', text: `Invited ${body.name} as ${roleName}`,
      storeId: storeIds.length === 1 ? storeIds[0] : null, target: { type: 'staff', id },
    });
    return { staff: await this.get(id, viewer), inviteSent };
  }

  async resendInvite(id: number, viewer: StaffPrincipal): Promise<{ inviteSent: boolean }> {
    const target = await this.findVisible(id, viewer);
    await this.checkCanEdit(target, viewer, this.db);
    if (target.status !== 'invited') throw new ConflictException({ code: 'ALREADY_JOINED', message: 'This person has already set a password.' });

    const { token, hash } = newLinkToken(); // a new link; the old one stops working
    await this.db('staff').where({ id }).update({ invite_token_hash: hash, invite_expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000) });
    const inviteSent = await this.sendInvite(target.email, target.name, viewer.name, token);
    await this.activity.log({ by: viewer, area: 'staff', text: `Sent ${target.name} a new invite`, target: { type: 'staff', id } });
    return { inviteSent };
  }

  async update(id: number, body: UpdateStaffBody, viewer: StaffPrincipal): Promise<StaffView> {
    const lines: string[] = [];
    let storeForLog: number | null = null;

    await this.db.transaction(async (trx) => {
      const target = await this.findVisible(id, viewer, trx);
      const self = target.id === viewer.id;
      if (self && (body.roleId !== undefined || body.storeIds !== undefined || body.status !== undefined)) {
        throw new ConflictException({ code: 'SELF_CHANGE', message: 'Ask someone else to change your own role, stores or access.' });
      }
      if (!self) await this.checkCanEdit(target, viewer, trx);

      const isOwner = target.role_slug === STORE_OWNER;
      if (isOwner && (body.roleId !== undefined || body.storeIds !== undefined)) {
        throw new ConflictException({ code: 'OWNER_VIA_PARTNER', message: 'A store owner’s stores come from their business under Stores.' });
      }

      const row: Record<string, unknown> = {};
      if (body.name !== undefined) row.name = body.name;
      if (body.phone !== undefined) row.phone = body.phone;
      if (body.onShift !== undefined) row.on_shift = body.onShift;

      // Role and stores are checked together: a store role needs stores, an "all" role has none.
      if (body.roleId !== undefined || body.storeIds !== undefined) {
        const currentStores = (await trx('staff_stores').where({ staff_id: id }).pluck<number[]>('store_id')).map(Number);
        const { role, storeIds } = await this.checkAssignable(viewer, body.roleId ?? target.role_id, body.storeIds ?? currentStores, trx);
        if (target.role_slug === SUPER_ADMIN && role.slug !== SUPER_ADMIN && target.status === 'active' && (await this.activeSuperAdmins(trx)) <= 1) {
          throw new ConflictException({ code: 'LAST_SUPER_ADMIN', message: 'ZapKart needs at least one super admin.' });
        }
        if (role.id !== target.role_id) {
          row.role_id = role.id;
          lines.push(`Changed ${target.name}'s role from ${target.role_name} to ${role.name}`);
        }
        const same = storeIds.length === currentStores.length && storeIds.every((s) => currentStores.includes(s));
        if (!same) {
          await trx('staff_stores').where({ staff_id: id }).delete();
          if (storeIds.length) await trx('staff_stores').insert(storeIds.map((store_id) => ({ staff_id: id, store_id })));
          const names = storeIds.length ? await trx('stores').whereIn('id', storeIds).orderBy('name').pluck<string[]>('name') : [];
          lines.push(`Changed ${target.name}'s stores to ${names.join(', ') || 'every store'}`);
        }
        if (storeIds.length === 1) storeForLog = storeIds[0];
      }

      if (body.status !== undefined && body.status !== target.status) {
        if (target.status === 'invited') {
          if (body.status === 'active') throw new ConflictException({ code: 'NOT_JOINED', message: 'This person has not set a password yet.' });
          row.invite_token_hash = null; // turning off an invite also kills its link
        }
        if (body.status === 'off' && target.role_slug === SUPER_ADMIN && target.status === 'active' && (await this.activeSuperAdmins(trx)) <= 1) {
          throw new ConflictException({ code: 'LAST_SUPER_ADMIN', message: 'ZapKart needs at least one super admin.' });
        }
        // Deactivated before they ever set a password: back to "invited", so a new invite can be sent
        const joined = body.status === 'off' || Boolean((await trx('staff').where({ id }).first<{ password_hash: string | null }>('password_hash')).password_hash);
        row.status = joined ? body.status : 'invited';
        if (body.status === 'off') {
          row.token_version = trx.raw('token_version + 1'); // every access token they hold stops working
          lines.push(`Deactivated ${target.name}`);
        } else {
          lines.push(`Activated ${target.name} again`);
        }
      }

      if (Object.keys(row).length) await trx('staff').where({ id }).update(row);
      if (body.status === 'off') await trx('refresh_tokens').where({ subject_type: 'staff', subject_id: id }).delete(); // and every login cookie
      if (lines.length === 0 && (body.name !== undefined || body.phone !== undefined)) lines.push(`Updated ${target.name}'s details`);
    });

    for (const text of lines) await this.activity.log({ by: viewer, area: 'staff', text, storeId: storeForLog, target: { type: 'staff', id } });
    return this.get(id, viewer);
  }

  /**
   * Removes the account for good: their logins and store links go too, and the email can be invited again.
   * Orders, tickets, payouts and the activity log keep the person's name, because it is stored beside the id.
   */
  async remove(id: number, viewer: StaffPrincipal): Promise<void> {
    const target = await this.db.transaction(async (trx) => {
      const person = await this.findVisible(id, viewer, trx);
      if (Number(person.id) === viewer.id) throw new ConflictException({ code: 'SELF_CHANGE', message: 'You cannot delete your own account.' });
      await this.checkCanEdit(person, viewer, trx);
      if (person.role_slug === STORE_OWNER) {
        throw new ConflictException({ code: 'OWNER_VIA_PARTNER', message: 'A store owner belongs to their business under Stores, so they can only be deactivated.' });
      }
      if (person.role_slug === SUPER_ADMIN && person.status === 'active' && (await this.activeSuperAdmins(trx)) <= 1) {
        throw new ConflictException({ code: 'LAST_SUPER_ADMIN', message: 'ZapKart needs at least one super admin.' });
      }
      const stores = (await trx('staff_stores').where({ staff_id: id }).pluck<number[]>('store_id')).map(Number);
      await trx('refresh_tokens').where({ subject_type: 'staff', subject_id: id }).delete();
      await trx('staff').where({ id }).delete();
      return { ...person, storeId: stores.length === 1 ? stores[0] : null };
    });
    if (target.photo_url) await this.uploads.removeQuietly(target.photo_url);
    await this.activity.log({ by: viewer, area: 'staff', text: `Deleted ${target.name}'s account (${target.role_name})`, storeId: target.storeId, target: { type: 'staff', id } });
  }

  /** Emails the invite. A failed email never undoes the invite: the answer says so and it can be sent again. */
  /** Emails the set-password link. Also used for store owners (stores module). */
  async sendInvite(email: string, name: string, by: string, token: string): Promise<boolean> {
    const link = `${this.config.get('ADMIN_URL', { infer: true })}/set-password?token=${token}`;
    if (this.config.get('NODE_ENV', { infer: true }) === 'development') this.logger.warn(`Invite link for ${email}: ${link}`);
    try {
      await this.mail.sendStaffInvite(email, name, by, link);
      return true;
    } catch (error) {
      this.logger.error(`Invite email to ${email} failed: ${(error as Error).message}`);
      return false;
    }
  }
}
