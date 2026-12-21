import type { Knex } from 'knex';

// Phase 5, orders: shoppers' saved addresses, orders with their items and timeline, and payment attempts.
// Coupons come with the Offers phase, refunds with the Support phase: their columns wait until then.
export async function up(knex: Knex): Promise<void> {
  // Home, Work and other places of a shopper. The pincode decides which store delivers.
  await knex.schema.createTable('customer_addresses', (table) => {
    table.bigIncrements('id');
    table.bigInteger('customer_id').unsigned().notNullable().references('customers.id').onDelete('CASCADE').index();
    table.enum('kind', ['Home', 'Work', 'Other']).notNullable();
    table.string('name', 40); // the shopper's own name for an "Other" address: "Parents"
    table.string('house', 60).notNullable(); // flat or house number
    table.string('floor', 20);
    table.string('building', 120);
    table.string('landmark', 120);
    table.string('street', 200).notNullable();
    table.string('area', 100).notNullable(); // locality picked on the map: "HAL 2nd Stage"
    table.specificType('pincode', 'CHAR(6)').notNullable();
    table.decimal('lat', 9, 6);
    table.decimal('lng', 9, 6);
    table.string('receiver_name', 100); // who takes the order at the door
    table.specificType('receiver_phone', 'CHAR(10)');
    table.boolean('is_default').notNullable().defaultTo(false); // the backend keeps exactly one per shopper
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
  });

  // One row per order. The bill and the address are COPIES: changing a price or an address later never changes an old order.
  await knex.schema.createTable('orders', (table) => {
    table.bigIncrements('id'); // shown as "ZK-" + id
    table.bigInteger('customer_id').unsigned().notNullable().references('customers.id');
    table.bigInteger('store_id').unsigned().notNullable().references('stores.id');
    table.enum('status', ['placed', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled']).notNullable().defaultTo('placed');
    table.dateTime('placed_at').notNullable();
    table.tinyint('eta_minutes').unsigned().notNullable(); // the promise at the time of ordering
    table.integer('item_total').notNullable(); // paise, all money columns
    table.integer('mrp_total').notNullable(); // for "You saved ₹…"
    table.integer('delivery_fee').notNullable();
    table.integer('handling_fee').notNullable();
    table.integer('total').notNullable(); // what the shopper pays
    table.json('address').notNullable(); // copy of the address at that moment
    table.string('note', 255);
    table.enum('payment_method', ['upi', 'card', 'netbanking', 'cod']).notNullable();
    // pending: the payment page is open (the store doesn't see the order yet) · due: cash on delivery
    table.enum('payment_state', ['pending', 'paid', 'failed', 'due', 'part_refunded', 'refunded', 'free']).notNullable();
    table.dateTime('paid_at');
    table.string('rider_name', 100);
    table.specificType('rider_phone', 'CHAR(10)');
    table.dateTime('accepted_at');
    table.dateTime('packed_at');
    table.dateTime('out_for_delivery_at');
    table.dateTime('delivered_at').index();
    table.dateTime('cancelled_at');
    table.string('cancel_reason', 255);
    table.enum('cancelled_by', ['shopper', 'store', 'support', 'system']);
    table.specificType('idempotency_key', 'CHAR(36)').notNullable(); // a double click makes one order, not two
    table.unique(['customer_id', 'idempotency_key']);
    table.index(['store_id', 'status', 'placed_at']); // a store's order list and packing queue
    table.index(['customer_id', 'placed_at']); // "My orders"
    table.index(['payment_state', 'placed_at']); // payments left open too long
  });
  // Order numbers start at ZK-10001
  await knex.raw('ALTER TABLE orders AUTO_INCREMENT = 10001');

  // What was bought: one row per pack, copied as it was.
  await knex.schema.createTable('order_items', (table) => {
    table.bigIncrements('id');
    table.bigInteger('order_id').unsigned().notNullable().references('orders.id').onDelete('CASCADE').index();
    table.bigInteger('product_id').unsigned().notNullable().references('products.id'); // RESTRICT: a product with orders is archived, never deleted
    table.bigInteger('pack_id').unsigned().notNullable().references('product_packs.id');
    table.string('name', 200).notNullable();
    table.string('pack_label', 40).notNullable();
    table.string('image_url', 500);
    table.smallint('quantity').unsigned().notNullable();
    table.integer('price').notNullable(); // paise, for one
    table.integer('mrp').notNullable();
  });

  // The timeline on the order page: "Accepted by Imran". Only ever inserted.
  await knex.schema.createTable('order_events', (table) => {
    table.bigIncrements('id');
    table.bigInteger('order_id').unsigned().notNullable().references('orders.id').onDelete('CASCADE');
    table.string('label', 120).notNullable();
    table.bigInteger('by_staff_id').unsigned().references('staff.id').onDelete('SET NULL'); // NULL: the shopper or the system
    table.string('by_name', 100); // the name at that time
    table.dateTime('at').notNullable();
    table.index(['order_id', 'at']);
  });

  // Each try to pay online through Razorpay. One order can have several (a failed UPI, then a card).
  await knex.schema.createTable('payments', (table) => {
    table.bigIncrements('id');
    table.bigInteger('order_id').unsigned().notNullable().references('orders.id').onDelete('CASCADE').index();
    table.enum('provider', ['razorpay']).notNullable().defaultTo('razorpay');
    table.string('provider_order_id', 40).notNullable().unique(); // Razorpay's order id
    table.string('provider_payment_id', 40).unique(); // set when paid; unique, so the same payment can't count twice
    table.enum('method', ['upi', 'card', 'netbanking']);
    table.integer('amount').notNullable(); // paise
    table.enum('status', ['created', 'paid', 'failed', 'refunded']).notNullable().defaultTo('created');
    table.string('refund_id', 40); // Razorpay's refund id, when the money went back
    table.dateTime('paid_at');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('payments');
  await knex.schema.dropTable('order_events');
  await knex.schema.dropTable('order_items');
  await knex.schema.dropTable('orders');
  await knex.schema.dropTable('customer_addresses');
}
