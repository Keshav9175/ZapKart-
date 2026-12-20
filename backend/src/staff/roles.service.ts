import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import type { StaffPrincipal } from '../access/access.service.js';
import { permissionIds, permissionNeeds, SUPER_ADMIN, withNeeds, type Permission } from '../access/permissions.js';
import { ActivityService } from '../activity/activity.service.js';
import { MYSQL } from '../database/mysql.provider.js';
import type { RoleInput, RoleUpdate, RoleView } from './staff.schemas.js';

interface RoleRow {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  scope: 'all' | 'store';
  home: RoleView['home'];
  built_in: number;
  locked: number;
}

const slugify = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 34) || 'role';
const notFound = () => new NotFoundException({ code: 'NO_ROLE', message: 'This role does not exist.' });

/** Roles and what they can do. */
@Injectable()
export class RolesService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
  ) {}

  permissionList() {
    return permissionIds.map((id) => ({ id, needs: permissionNeeds[id] ?? null }));
  }

  async list(): Promise<RoleView[]> {
    const [roles, perms, counts] = await Promise.all([
      this.db('roles').orderBy('id').select<RoleRow[]>('id', 'slug', 'name', 'description', 'scope', 'home', 'built_in', 'locked'),
      this.db('role_permissions').select<{ role_id: number; permission: string }[]>('role_id', 'permission'),
      this.db('staff').whereNot('status', 'off').groupBy('role_id').select('role_id').count<{ role_id: number; n: number }[]>({ n: 'id' }),
    ]);
    return roles.map((role) => this.toView(role, perms, counts));
  }

  async get(id: number): Promise<RoleView> {
    const role = await this.db('roles').where({ id }).first<RoleRow | undefined>('id', 'slug', 'name', 'description', 'scope', 'home', 'built_in', 'locked');
    if (!role) throw notFound();
    const [perms, counts] = await Promise.all([
      this.db('role_permissions').where({ role_id: id }).select<{ role_id: number; permission: string }[]>('role_id', 'permission'),
      this.db('staff').where({ role_id: id }).whereNot('status', 'off').groupBy('role_id').select('role_id').count<{ role_id: number; n: number }[]>({ n: 'id' }),
    ]);
    return this.toView(role, perms, counts);
  }

  private toView(role: RoleRow, perms: { role_id: number; permission: string }[], counts: { role_id: number; n: number }[]): RoleView {
    const mine = new Set(perms.filter((p) => p.role_id === role.id).map((p) => p.permission));
    return {
      id: role.id, slug: role.slug, name: role.name, description: role.description, scope: role.scope, home: role.home,
      builtIn: Boolean(role.built_in), locked: Boolean(role.locked),
      permissions: permissionIds.filter((p) => mine.has(p)),
      staffCount: Number(counts.find((c) => c.role_id === role.id)?.n ?? 0),
    };
  }

  /** Nobody can create or change a role so it does more than they can themselves. */
  private checkNotAbove(viewer: StaffPrincipal, permissions: readonly Permission[]) {
    if (viewer.role.slug === SUPER_ADMIN) return;
    const missing = permissions.filter((p) => !viewer.permissions.has(p));
    if (missing.length) {
      throw new ForbiddenException({ code: 'ROLE_TOO_HIGH', field: 'permissions', message: 'A role can only have permissions you have yourself.', missing });
    }
  }

  async create(body: RoleInput, viewer: StaffPrincipal): Promise<RoleView> {
    const permissions = withNeeds(body.permissions);
    this.checkNotAbove(viewer, permissions);

    const id = await this.db.transaction(async (trx) => {
      // "Night packer" → "night-packer", or "night-packer-2" when taken.
      const base = slugify(body.name);
      const taken = new Set(await trx('roles').where('slug', 'like', `${base}%`).pluck<string[]>('slug'));
      let slug = base;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

      const [id] = await trx('roles').insert({ slug, name: body.name, description: body.description ?? null, scope: body.scope, home: body.home });
      if (permissions.length) await trx('role_permissions').insert(permissions.map((permission) => ({ role_id: id, permission })));
      return Number(id);
    });
    await this.activity.log({ by: viewer, area: 'staff', text: `Created the role ${body.name}`, target: { type: 'role', id } });
    return this.get(id);
  }

  async update(id: number, body: RoleUpdate, viewer: StaffPrincipal): Promise<RoleView> {
    const before = await this.get(id);
    if (before.locked) throw new ForbiddenException({ code: 'ROLE_LOCKED', message: 'The super admin role cannot be changed.' });
    this.checkNotAbove(viewer, before.permissions); // can't edit a role above your own…
    const permissions = body.permissions ? withNeeds(body.permissions) : undefined;
    if (permissions) this.checkNotAbove(viewer, permissions); // …or lift one above it

    await this.db.transaction(async (trx) => {
      if (body.scope && body.scope !== before.scope) {
        const users = await trx('staff').where({ role_id: id }).whereNot('status', 'off').first('id');
        if (users) throw new ConflictException({ code: 'ROLE_IN_USE', field: 'scope', message: 'Move everyone to another role before changing where this role works.' });
      }
      const row: Record<string, unknown> = {};
      if (body.name !== undefined) row.name = body.name;
      if (body.description !== undefined) row.description = body.description;
      if (body.scope !== undefined) row.scope = body.scope;
      if (body.home !== undefined) row.home = body.home;
      if (Object.keys(row).length) await trx('roles').where({ id }).update(row);
      if (permissions) {
        await trx('role_permissions').where({ role_id: id }).delete();
        if (permissions.length) await trx('role_permissions').insert(permissions.map((permission) => ({ role_id: id, permission })));
      }
    });

    const after = await this.get(id);
    const added = after.permissions.filter((p) => !before.permissions.includes(p));
    const removed = before.permissions.filter((p) => !after.permissions.includes(p));
    const parts = [added.length ? `added ${added.join(', ')}` : '', removed.length ? `removed ${removed.join(', ')}` : ''].filter(Boolean);
    await this.activity.log({ by: viewer, area: 'staff', text: `Changed the role ${after.name}${parts.length ? `: ${parts.join('; ')}` : ''}`, target: { type: 'role', id } });
    return after;
  }

  async remove(id: number, viewer: StaffPrincipal): Promise<void> {
    const role = await this.get(id);
    if (role.builtIn) throw new ConflictException({ code: 'BUILT_IN', message: 'Roles that come with ZapKart can be changed but not deleted.' });
    const anyone = await this.db('staff').where({ role_id: id }).first('id'); // people who are off still point at it
    if (anyone) throw new ConflictException({ code: 'ROLE_IN_USE', message: 'Move everyone with this role to another role first.' });
    await this.db('roles').where({ id }).delete(); // its permission rows go with it (ON DELETE CASCADE)
    await this.activity.log({ by: viewer, area: 'staff', text: `Deleted the role ${role.name}` });
  }
}

