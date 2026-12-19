import type { Knex } from 'knex';

// Shoppers. They log in with a one-time code sent to their phone or email.
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('customers', (table) => {
    table.bigIncrements('id'); // BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
    table.string('first_name', 60);
    table.string('last_name', 60);
    table.specificType('phone', 'CHAR(10)').unique(); // 10 digits, starts with 6–9. Many NULLs are fine.
    table.string('email', 190).unique(); // always lower case
    table.boolean('wants_offers').notNullable().defaultTo(true);
    table.boolean('blocked').notNullable().defaultTo(false); // blocked = cannot place orders
    table.integer('token_version').unsigned().notNullable().defaultTo(0); // +1 = log out everywhere
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.index(['first_name', 'last_name']); // admin search by name
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('customers');
}
