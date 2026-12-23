import type { Knex } from 'knex';

// A shopper's own profile photo. Staff already have staff.photo_url.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('customers', (table) => {
    table.string('photo_url', 500);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('customers', (table) => {
    table.dropColumn('photo_url');
  });
}
