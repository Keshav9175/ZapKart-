import type { Knex } from 'knex';

// Phase 8, payouts: what ZapKart pays each business once a week, and money added or taken off by hand.
export async function up(knex: Knex): Promise<void> {
  // One row per business per week. Until it is paid, its numbers are counted live from delivered orders
  // and refunds. When it is paid they are frozen into `totals`, so a paid payout never changes.
  await knex.schema.createTable('payouts', (table) => {
    table.bigIncrements('id'); // shown as PO-1001
    table.bigInteger('partner_id').unsigned().notNullable().references('partners.id').onDelete('CASCADE');
    table.date('week_start').notNullable(); // Monday, India time
    table.enum('status', ['open', 'held', 'paid']).notNullable().defaultTo('open');
    table.string('hold_reason', 255);
    table.bigInteger('held_by').unsigned().references('staff.id').onDelete('SET NULL');
    table.string('held_by_name', 100); // kept even if the person is removed later
    table.dateTime('held_at');
    table.date('paid_on'); // day of the bank transfer
    table.string('paid_reference', 40).unique(); // bank reference (UTR): one transfer pays one payout
    table.bigInteger('paid_by').unsigned().references('staff.id').onDelete('SET NULL');
    table.string('paid_by_name', 100);
    table.dateTime('paid_at');
    table.json('totals'); // every number, frozen when paid: sold, refunds, commission, adjustments, amount, per store, orders, refunds
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.unique(['partner_id', 'week_start']); // one per business per week
    table.index(['status', 'week_start']);
  });
  await knex.raw('ALTER TABLE payouts AUTO_INCREMENT = 1001');

  // Money added (above zero) or taken off (below zero) by hand. Only while the payout is not paid.
  await knex.schema.createTable('payout_adjustments', (table) => {
    table.bigIncrements('id');
    table.bigInteger('payout_id').unsigned().notNullable().references('payouts.id').onDelete('CASCADE').index();
    table.integer('amount').notNullable(); // paise
    table.string('reason', 120).notNullable(); // the owner sees it
    table.bigInteger('by_staff_id').unsigned().references('staff.id').onDelete('SET NULL');
    table.string('by_name', 100).notNullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('payout_adjustments');
  await knex.schema.dropTableIfExists('payouts');
}
