import type { Knex } from 'knex';

// Phase 3, stores: stock per store, a short name (slug) for each business, and room for landline numbers.
export async function up(knex: Knex): Promise<void> {
  // "fresh-basket": the admin panel's links and filters use it, like stores use theirs.
  await knex.schema.alterTable('partners', (table) => {
    table.string('slug', 100).after('id');
  });
  await knex('partners').whereNull('slug').update({ slug: knex.raw("CONCAT('business-', id)") });
  await knex.schema.alterTable('partners', (table) => {
    table.string('slug', 100).notNullable().unique().alter();
  });

  // A store phone can be a landline with its area code: "080 4011 2201" has 11 digits.
  await knex.schema.alterTable('stores', (table) => {
    table.string('phone', 16).alter();
  });

  // How many of one pack one store has. One row per store per pack.
  await knex.schema.createTable('inventory', (table) => {
    table.bigInteger('store_id').unsigned().notNullable().references('stores.id').onDelete('CASCADE');
    table.bigInteger('pack_id').unsigned().notNullable().references('product_packs.id').onDelete('CASCADE');
    table.bigInteger('product_id').unsigned().notNullable().references('products.id').index(); // copied from the pack: a whole product in one query
    table.integer('stock').unsigned().notNullable().defaultTo(0); // UNSIGNED: can never go below 0
    table.integer('reorder_at').unsigned().notNullable().defaultTo(5); // "running low" at or below this
    table.boolean('hidden').notNullable().defaultTo(false); // staff stopped selling it here, count kept
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.primary(['store_id', 'pack_id']);
    table.index(['store_id', 'stock']); // sold-out and low-stock lists
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('inventory');
  await knex.schema.alterTable('stores', (table) => {
    table.specificType('phone', 'CHAR(10)').alter();
  });
  await knex.schema.alterTable('partners', (table) => {
    table.dropUnique(['slug']);
    table.dropColumn('slug');
  });
}
