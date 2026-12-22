import type { Knex } from 'knex';

// Phase 10: a shopper can delete their account. The row stays (orders and payouts point at it),
// but everything about the person is emptied and this date is set.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('customers', (table) => {
    table.dateTime('deleted_at');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('customers', (table) => {
    table.dropColumn('deleted_at');
  });
}
