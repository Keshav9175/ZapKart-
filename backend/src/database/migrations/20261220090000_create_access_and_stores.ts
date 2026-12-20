import type { Knex } from 'knex';

// Who runs ZapKart: partners (businesses) own stores; staff log in to the admin panel with a role;
// a role is a list of permissions. Plus the one row of platform settings (fees and rules).
export async function up(knex: Knex): Promise<void> {
  // A business that sells through ZapKart. The screens call them "owners".
  await knex.schema.createTable('partners', (table) => {
    table.bigIncrements('id');
    table.string('name', 150).notNullable(); // "Fresh Basket Retail"
    table.string('kind', 40); // "Sole owner", "Partnership", "Private limited"
    table.string('owner_name', 100).notNullable();
    table.string('email', 190).notNullable().unique(); // their admin login is sent here
    table.specificType('phone', 'CHAR(10)').notNullable();
    table.string('gst', 15);
    table.specificType('pan', 'CHAR(10)');
    table.string('fssai_number', 14); // food licence
    table.date('fssai_valid_till');
    table.string('bank_holder', 100);
    table.specificType('bank_account_enc', 'VARBINARY(255)'); // encrypted by the backend, never plain
    table.specificType('bank_account_last4', 'CHAR(4)'); // the only part shown on screen
    table.specificType('bank_ifsc', 'CHAR(11)');
    table.json('documents'); // file URLs: { gst, pan, fssai, cheque }
    table.enum('status', ['invited', 'active']).notNullable().defaultTo('invited');
    table.decimal('commission', 5, 2); // their own percent; NULL = settings.commission
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
  });

  // One dark store in one area.
  await knex.schema.createTable('stores', (table) => {
    table.bigIncrements('id');
    table.bigInteger('partner_id').unsigned().notNullable().references('partners.id'); // the business that owns it
    table.string('name', 100).notNullable(); // area name: "Indiranagar"
    table.string('slug', 100).notNullable().unique();
    table.string('building', 150);
    table.string('street', 150);
    table.string('area', 100);
    table.string('landmark', 150);
    table.specificType('pincode', 'CHAR(6)');
    table.string('city', 60);
    table.string('state', 60);
    table.decimal('lat', 9, 6);
    table.decimal('lng', 9, 6);
    table.specificType('phone', 'CHAR(10)');
    table.time('opens_at').notNullable().defaultTo('06:00:00');
    table.time('closes_at').notNullable().defaultTo('23:30:00');
    table.decimal('radius_km', 4, 1);
    table.tinyint('eta_minutes').unsigned().notNullable().defaultTo(15);
    table.enum('status', ['setup', 'open', 'paused', 'closed']).notNullable().defaultTo('setup'); // closed = archived
    table.string('pause_reason', 120);
    table.enum('status_before_archive', ['setup', 'open', 'paused']);
    table.enum('premises', ['owned', 'rented']);
    table.string('proof_file_url', 500);
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
  });

  // The pincodes a store delivers to. The website picks the store from the address pincode.
  await knex.schema.createTable('store_pincodes', (table) => {
    table.bigInteger('store_id').unsigned().notNullable().references('stores.id').onDelete('CASCADE');
    table.specificType('pincode', 'CHAR(6)').notNullable().index(); // "which store serves 560038?"
    table.primary(['store_id', 'pincode']);
  });

  // A role: a name, where it works and its home page. Its permissions are rows in role_permissions.
  await knex.schema.createTable('roles', (table) => {
    table.increments('id');
    table.string('slug', 40).notNullable().unique(); // "super-admin", "packer"
    table.string('name', 60).notNullable();
    table.string('description', 255);
    table.enum('scope', ['all', 'store']).notNullable(); // store = only the stores in staff_stores
    table.enum('home', ['network', 'store', 'packing', 'stock', 'catalog', 'support']).notNullable();
    table.boolean('built_in').notNullable().defaultTo(false); // comes with ZapKart: edit yes, delete no
    table.boolean('locked').notNullable().defaultTo(false); // super admin: no changes at all
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
  });

  await knex.schema.createTable('role_permissions', (table) => {
    table.integer('role_id').unsigned().notNullable().references('roles.id').onDelete('CASCADE');
    table.string('permission', 40).notNullable(); // "orders.pack"
    table.primary(['role_id', 'permission']);
  });

  // Everyone who logs in to the admin panel.
  await knex.schema.createTable('staff', (table) => {
    table.bigIncrements('id');
    table.string('name', 100).notNullable();
    table.string('email', 190).notNullable().unique(); // lower case; used to log in
    table.specificType('phone', 'CHAR(10)');
    table.string('password_hash', 255); // argon2id hash; NULL while still invited
    table.string('photo_url', 500);
    table.integer('role_id').unsigned().notNullable().references('roles.id').index(); // a role in use can't be deleted
    table.bigInteger('partner_id').unsigned().references('partners.id'); // store owners only
    table.enum('status', ['invited', 'active', 'off']).notNullable().defaultTo('invited'); // off = no access, kept for history
    table.boolean('on_shift').notNullable().defaultTo(false);
    table.datetime('last_seen_at');
    table.integer('token_version').unsigned().notNullable().defaultTo(0); // +1 = every login token stops working
    table.specificType('invite_token_hash', 'CHAR(64)').unique(); // "set your password" link
    table.datetime('invite_expires_at');
    table.specificType('reset_token_hash', 'CHAR(64)').unique(); // "forgot password" link
    table.datetime('reset_expires_at');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
  });

  // Which stores a person works at. Empty for roles with scope "all".
  await knex.schema.createTable('staff_stores', (table) => {
    table.bigInteger('staff_id').unsigned().notNullable().references('staff.id').onDelete('CASCADE');
    table.bigInteger('store_id').unsigned().notNullable().references('stores.id').index(); // team of one store
    table.primary(['staff_id', 'store_id']);
  });

  // Platform settings. Exactly one row, id 1. Money in paise.
  await knex.schema.createTable('settings', (table) => {
    table.tinyint('id').unsigned().primary();
    table.integer('free_delivery_from').notNullable();
    table.integer('delivery_fee').notNullable();
    table.integer('handling_fee').notNullable();
    table.integer('minimum_order').notNullable();
    table.tinyint('max_per_item').unsigned().notNullable();
    table.smallint('pack_within').unsigned(); // minutes
    table.smallint('deliver_within').unsigned(); // minutes
    table.boolean('cash_on_delivery').notNullable().defaultTo(true);
    table.boolean('auto_pause').notNullable().defaultTo(false);
    table.json('alerts'); // { late, stock, refund, dailyEmail }
    table.json('reply_targets'); // support answer times in minutes: { moving, delivered, other }
    table.integer('refund_limit').notNullable(); // above this a refund needs approval
    table.decimal('commission', 5, 2).notNullable(); // percent ZapKart keeps
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.check('?? = 1', ['id'], 'settings_one_row');
  });

  // The one row, with the same fees and rules the website design uses.
  await knex('settings').insert({
    id: 1,
    free_delivery_from: 19900,
    delivery_fee: 2500,
    handling_fee: 500,
    minimum_order: 4900,
    max_per_item: 10,
    pack_within: 3,
    deliver_within: 15,
    cash_on_delivery: true,
    auto_pause: false,
    alerts: JSON.stringify({ late: true, stock: true, refund: true, dailyEmail: false }),
    reply_targets: JSON.stringify({ moving: 5, delivered: 60, other: 240 }),
    refund_limit: 50000,
    commission: 12,
  });
}

export async function down(knex: Knex): Promise<void> {
  for (const table of ['settings', 'staff_stores', 'staff', 'role_permissions', 'roles', 'store_pincodes', 'stores', 'partners']) {
    await knex.schema.dropTable(table);
  }
}
