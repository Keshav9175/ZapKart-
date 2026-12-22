import type { Knex } from 'knex';

// Alert emails and the automatic pause.
export async function up(knex: Knex): Promise<void> {
  // What was already told, so nobody gets the same email twice, also after a restart.
  await knex.schema.createTable('alerts_sent', (table) => {
    table.string('kind', 20).notNullable(); // late, stock, ticket, refund, daily
    table.string('ref', 60).notNullable(); // the order, "store:pack", ticket, refund, or "day:person"
    table.dateTime('sent_at').notNullable();
    table.primary(['kind', 'ref']);
  });
  await knex.schema.alterTable('stores', (table) => {
    // paused: ZapKart made it inactive, and will open it again. kept_open: a person opened it again while it was still busy.
    table.enum('auto_pause', ['paused', 'kept_open']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('stores', (table) => {
    table.dropColumn('auto_pause');
  });
  await knex.schema.dropTable('alerts_sent');
}
