import type { Knex } from 'knex';

// Phase 7, support: tickets (the messages live in MongoDB "ticket_threads"), refunds and replacements.
// A replacement is a free order that points back at the order it makes up for.
export async function up(knex: Knex): Promise<void> {
  // One problem a shopper told us about. Numbers start at TK-1001.
  await knex.schema.createTable('tickets', (table) => {
    table.bigIncrements('id'); // shown as "TK-" + id
    table.bigInteger('customer_id').unsigned().notNullable().references('customers.id');
    table.bigInteger('order_id').unsigned().references('orders.id'); // NULL: not about an order
    table.bigInteger('store_id').unsigned().references('stores.id'); // the order's store, so its team sees the ticket
    table.enum('problem', ['missing', 'wrong', 'damaged', 'late', 'payment', 'other']).notNullable();
    table.enum('wants', ['refund', 'replacement']); // what the shopper asked for, when items are affected
    table.string('upi', 60); // where a cash order's refund goes
    table.enum('status', ['new', 'progress', 'waiting', 'solved']).notNullable().defaultTo('new');
    table.bigInteger('assigned_to').unsigned().references('staff.id').onDelete('SET NULL');
    // Which reply target counts: where the order was when the problem came in
    table.enum('speed', ['moving', 'delivered', 'other']).notNullable();
    table.dateTime('waiting_since'); // the shopper wrote and nobody answered yet: the reply clock runs from here
    table.boolean('by_phone').notNullable().defaultTo(false);
    table.enum('store_question', ['asked', 'answered']); // support asked the store something
    table.boolean('reopened').notNullable().defaultTo(false);
    table.dateTime('solved_at');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.index(['status', 'waiting_since']); // the queue, most urgent first
    table.index(['assigned_to', 'status']); // "my tickets"
    table.index(['customer_id', 'created_at']); // a shopper's tickets
    table.index(['order_id']);
  });
  await knex.raw('ALTER TABLE tickets AUTO_INCREMENT = 1001');

  // Money or items given back on an order. Over the refund limit it waits for an admin.
  await knex.schema.createTable('refunds', (table) => {
    table.bigIncrements('id');
    table.bigInteger('order_id').unsigned().notNullable().references('orders.id').index();
    table.enum('kind', ['refund', 'replacement']).notNullable();
    table.boolean('whole').notNullable().defaultTo(false); // everything left, with delivery and handling
    table.integer('amount').notNullable(); // paise: what the shopper gets back, after the coupon's share
    table.integer('items_value').notNullable(); // paise: those items at full price, before the coupon (payouts use this)
    // waiting: needs an admin · sent: money on its way (or a replacement order made) · done: finished · declined: said no
    table.enum('state', ['waiting', 'sent', 'done', 'declined']).notNullable().index();
    table.bigInteger('asked_by').unsigned().references('staff.id').onDelete('SET NULL');
    table.string('asked_by_name', 100).notNullable(); // the name at that time
    table.dateTime('asked_at').notNullable();
    table.bigInteger('decided_by').unsigned().references('staff.id').onDelete('SET NULL');
    table.string('decided_by_name', 100);
    table.dateTime('decided_at');
    table.string('reason', 255); // why it was declined
    table.bigInteger('ticket_id').unsigned().references('tickets.id').index();
    table.bigInteger('replacement_order_id').unsigned().references('orders.id'); // the free order that brings the items
    table.string('upi', 60); // cash orders: where the money goes
    table.string('provider_refund_id', 40).unique(); // Razorpay's refund id: the same refund can't count twice
  });

  // Which items, and how many. Never more than bought minus earlier refunds and replacements.
  await knex.schema.createTable('refund_items', (table) => {
    table.bigInteger('refund_id').unsigned().notNullable().references('refunds.id').onDelete('CASCADE');
    table.bigInteger('order_item_id').unsigned().notNullable().references('order_items.id');
    table.smallint('quantity').unsigned().notNullable();
    table.primary(['refund_id', 'order_item_id']);
  });

  // A replacement order knows what it makes up for
  await knex.schema.alterTable('orders', (table) => {
    table.bigInteger('replaces_order_id').unsigned().references('orders.id');
    table.bigInteger('replaces_ticket_id').unsigned().references('tickets.id');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.alterTable('orders', (table) => {
    table.dropForeign(['replaces_order_id']);
    table.dropForeign(['replaces_ticket_id']);
    table.dropColumn('replaces_order_id');
    table.dropColumn('replaces_ticket_id');
  });
  await knex.schema.dropTable('refund_items');
  await knex.schema.dropTable('refunds');
  await knex.schema.dropTable('tickets');
}
