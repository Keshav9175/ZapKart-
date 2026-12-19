import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { MYSQL } from '../database/mysql.provider.js';
import { isPermission, type HomeLayout, type Permission, type Scope } from './permissions.js';

/** The logged-in staff member, loaded fresh on every admin request. */
export interface StaffPrincipal {
  id: number;
  name: string;
  email: string;
  status: 'invited' | 'active' | 'off';
  tokenVersion: number;
  partnerId: number | null;
  role: { id: number; slug: string; name: string; scope: Scope; home: HomeLayout };
  permissions: Set<Permission>;
  /** The stores this person works at. Empty for roles with scope "all" (they see every store). */
  storeIds: number[];
}

/** True when the person may see this store: every store for scope "all", else only their own. */
export const canSeeStore = (staff: StaffPrincipal, storeId: number) =>
  staff.role.scope === 'all' || staff.storeIds.includes(storeId);

/** For queries: undefined = no limit (scope "all"), else the ids to limit to. */
export const storeLimit = (staff: StaffPrincipal) => (staff.role.scope === 'all' ? undefined : staff.storeIds);

interface PrincipalRow {
  id: number;
  name: string;
  email: string;
  status: StaffPrincipal['status'];
  token_version: number;
  partner_id: number | null;
  role_id: number;
  role_slug: string;
  role_name: string;
  scope: Scope;
  home: HomeLayout;
}

@Injectable()
export class AccessService {
  constructor(@Inject(MYSQL) private readonly db: Knex) {}

  /** The person, their role, permissions and stores. Three small queries by primary key. */
  async loadPrincipal(staffId: number): Promise<StaffPrincipal | undefined> {
    const row = await this.db('staff as s')
      .join('roles as r', 'r.id', 's.role_id')
      .where('s.id', staffId)
      .first<PrincipalRow | undefined>(
        's.id', 's.name', 's.email', 's.status', 's.token_version', 's.partner_id',
        'r.id as role_id', 'r.slug as role_slug', 'r.name as role_name', 'r.scope', 'r.home',
      );
    if (!row) return undefined;

    const [permissions, storeIds] = await Promise.all([
      this.db('role_permissions').where({ role_id: row.role_id }).pluck<string[]>('permission'),
      row.scope === 'store' ? this.db('staff_stores').where({ staff_id: staffId }).pluck<number[]>('store_id') : Promise.resolve([]),
    ]);

    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      status: row.status,
      tokenVersion: row.token_version,
      partnerId: row.partner_id === null ? null : Number(row.partner_id),
      role: { id: row.role_id, slug: row.role_slug, name: row.role_name, scope: row.scope, home: row.home },
      permissions: new Set(permissions.filter(isPermission)),
      storeIds: storeIds.map(Number),
    };
  }

  /** "Last seen", written at most once a minute per person so it doesn't cost a write on every request. */
  async touchLastSeen(staffId: number): Promise<void> {
    await this.db('staff')
      .where({ id: staffId })
      .andWhere((q) => q.whereNull('last_seen_at').orWhere('last_seen_at', '<', new Date(Date.now() - 60_000)))
      .update({ last_seen_at: new Date() });
  }
}
