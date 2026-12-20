import type { Knex } from 'knex';
import { builtInRoles, SUPER_ADMIN } from '../../access/permissions.ts'; // .ts: knex runs this file directly with Node

// The roles ZapKart comes with. Safe to run again and again (also in production):
// - a missing built-in role is added with its default permissions;
// - a built-in role that exists keeps the permissions someone gave it in the admin panel;
// - Super admin always gets every permission (also new ones added in later versions).
export async function seed(knex: Knex): Promise<void> {
  for (const role of builtInRoles) {
    const existing = await knex('roles').where({ slug: role.slug }).first<{ id: number } | undefined>('id');
    let id = existing?.id;
    if (!id) {
      [id] = await knex('roles').insert({
        slug: role.slug, name: role.name, description: role.description, scope: role.scope, home: role.home,
        built_in: true, locked: Boolean(role.locked),
      });
    }
    if (!existing || role.slug === SUPER_ADMIN) {
      await knex('role_permissions').where({ role_id: id }).delete();
      await knex('role_permissions').insert(role.permissions.map((permission) => ({ role_id: id, permission })));
    }
  }
  console.log(`Built-in roles ready: ${builtInRoles.length}.`);
}
