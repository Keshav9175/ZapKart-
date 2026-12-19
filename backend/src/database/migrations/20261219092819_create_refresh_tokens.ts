import type { Knex } from 'knex';

// One row per logged-in device (shoppers now, staff later).
// The token itself is never saved: only its SHA-256 hash.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('refresh_tokens', (table) => {
    table.bigIncrements('id');
    table.enu('subject_type', ['customer', 'staff']).notNullable();
    table.bigInteger('subject_id').unsigned().notNullable(); // a customer id or a staff id
    table.specificType('token_hash', 'CHAR(64)').notNullable().unique();
    table.datetime('expires_at').notNullable(); // 30 days after it was made
    table.datetime('revoked_at'); // set on log out, on rotation, or when a stolen token is spotted
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index(['subject_type', 'subject_id']); // "log out everywhere"
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('refresh_tokens');
}
