import type { Knex } from 'knex';

// Phase 6, offers: coupon codes, where they work (stores, categories), and the coupon each order used.
export async function up(knex: Knex): Promise<void> {
  // One row per code. Money in paise, like everywhere.
  await knex.schema.createTable('coupons', (table) => {
    table.bigIncrements('id');
    table.string('code', 15).notNullable().unique(); // capital letters and numbers: "FRESH10"
    table.enum('kind', ['amount', 'percent', 'delivery']).notNullable(); // ₹ off, % off with a limit, or free delivery
    table.integer('amount').unsigned(); // kind "amount": paise off
    table.tinyint('percent').unsigned(); // kind "percent": 1–90
    table.integer('up_to').unsigned(); // kind "percent": the most it takes off, paise
    table.integer('min_order').unsigned().notNullable().defaultTo(0); // item total it starts working from, paise
    table.dateTime('starts_at').notNullable();
    table.dateTime('ends_at').notNullable();
    table.integer('total_uses').unsigned(); // null = no limit
    // How many orders use it right now. Goes up in the order's transaction (only while below total_uses)
    // and down again when that order is cancelled.
    table.integer('used').unsigned().notNullable().defaultTo(0);
    table.smallint('per_shopper').unsigned(); // null = no limit
    table.boolean('new_only').notNullable().defaultTo(false); // only shoppers without an order yet
    table.boolean('hidden').notNullable().defaultTo(false); // not in the cart's list; works when typed
    table.boolean('paused').notNullable().defaultTo(false);
    table.bigInteger('created_by').unsigned().references('staff.id').onDelete('SET NULL');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.index(['ends_at', 'starts_at']); // the live list
  });

  // Lists become child tables: no rows means every store / every product.
  await knex.schema.createTable('coupon_stores', (table) => {
    table.bigInteger('coupon_id').unsigned().notNullable().references('coupons.id').onDelete('CASCADE');
    table.bigInteger('store_id').unsigned().notNullable().references('stores.id').onDelete('CASCADE');
    table.primary(['coupon_id', 'store_id']);
  });
  await knex.schema.createTable('coupon_categories', (table) => {
    table.bigInteger('coupon_id').unsigned().notNullable().references('coupons.id').onDelete('CASCADE');
    table.integer('category_id').unsigned().notNullable().references('categories.id'); // INT, like categories.id. No cascade: a category an offer uses can't be deleted
    table.primary(['coupon_id', 'category_id']);
  });

  // The order keeps a COPY of what the coupon did, so editing or ending the offer later never changes it.
  await knex.schema.alterTable('orders', (table) => {
    table.bigInteger('coupon_id').unsigned().references('coupons.id'); // no delete: a used coupon can't be deleted, only ended
    table.integer('coupon_off').notNullable().defaultTo(0); // paise taken off the bill
    table.json('coupon'); // { code, delivery, packIds }: which items it worked on
    table.index(['coupon_id', 'customer_id']); // "uses per shopper"
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('orders', (table) => {
    table.dropForeign(['coupon_id']);
    table.dropIndex(['coupon_id', 'customer_id']);
    table.dropColumn('coupon');
    table.dropColumn('coupon_off');
    table.dropColumn('coupon_id');
  });
  await knex.schema.dropTableIfExists('coupon_categories');
  await knex.schema.dropTableIfExists('coupon_stores');
  await knex.schema.dropTableIfExists('coupons');
}
