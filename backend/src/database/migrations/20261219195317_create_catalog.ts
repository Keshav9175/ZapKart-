import type { Knex } from 'knex';

// The catalogue: aisles (categories), shelves (subcategories), products and the pack sizes they are sold in.
// Stock is not here. It is per store, so it comes later with the stores (the inventory table).
export async function up(knex: Knex): Promise<void> {
  // Aisles: "Dairy & eggs", "Snacks"...
  await knex.schema.createTable('categories', (table) => {
    table.increments('id'); // INT UNSIGNED AUTO_INCREMENT PRIMARY KEY
    table.string('slug', 60).notNullable().unique(); // "dairy". Used in the URL /category/dairy
    table.string('name', 80).notNullable();
    table.string('short_name', 30); // short label for the navigation bar
    table.string('image_url', 500);
    table.string('icon', 40); // lucide icon name, like "milk"
    table.enum('tint', ['mint', 'butter', 'peach', 'sky', 'lilac', 'rose', 'oat']); // tile colour
    table.smallint('sort_order').notNullable().defaultTo(0); // order on the website
    table.boolean('active').notNullable().defaultTo(true); // false = hidden from the website
    table.index(['active', 'sort_order']); // the website asks: active ones, in order
  });

  // Shelves inside aisles: "Milk", "Curd & paneer"...
  await knex.schema.createTable('subcategories', (table) => {
    table.increments('id');
    table.string('name', 80).notNullable();
    table.string('slug', 60).notNullable().unique();
    table.string('image_url', 500);
    table.smallint('sort_order').notNullable().defaultTo(0);
  });

  // Which shelf sits in which aisle. One shelf can sit in more than one aisle (many-to-many).
  await knex.schema.createTable('subcategory_categories', (table) => {
    table.integer('subcategory_id').unsigned().notNullable().references('subcategories.id').onDelete('CASCADE');
    table.integer('category_id').unsigned().notNullable().references('categories.id').onDelete('CASCADE');
    table.primary(['subcategory_id', 'category_id']); // the same pair can't be saved twice
    table.index('category_id'); // "all shelves of this aisle"
  });

  // The master product list. No price here (prices are per pack) and no stock (per store).
  await knex.schema.createTable('products', (table) => {
    table.bigIncrements('id'); // BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
    table.string('slug', 120).notNullable().unique(); // "amul-taaza-milk". Used in /product/:slug
    table.string('name', 200).notNullable().index(); // index: the search box
    table.string('brand', 100);
    table.integer('category_id').unsigned().notNullable().references('categories.id'); // a category with products can't be deleted
    table.integer('subcategory_id').unsigned().references('subcategories.id');
    table.string('image_url', 500); // main photo for lists
    table.enum('diet', ['veg', 'non-veg']);
    table.string('keywords', 500); // extra search words, comma separated: "doodh,breakfast"
    table.enum('status', ['draft', 'live', 'archived']).notNullable().defaultTo('draft'); // only "live" is shown to shoppers
    table.decimal('rating_avg', 2, 1).notNullable().defaultTo(0); // copy of the reviews, so lists can sort by it
    table.integer('rating_count').unsigned().notNullable().defaultTo(0);
    table.integer('version').unsigned().notNullable().defaultTo(1); // +1 on every admin edit (later)
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.raw('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'));
    table.index(['category_id', 'status']); // the category page
  });

  // Each size a product is sold in, with its own price. Its id is the "packId" carts and orders will use.
  await knex.schema.createTable('product_packs', (table) => {
    table.bigIncrements('id');
    table.bigInteger('product_id').unsigned().notNullable().references('products.id');
    table.string('label', 40).notNullable(); // what the shopper reads: "500 ml", "Pack of 4"
    table.integer('quantity').unsigned().notNullable(); // for "price per 100 g"
    table.enum('unit', ['g', 'ml', 'pc']).notNullable();
    table.integer('price').notNullable(); // paise (₹1 = 100 paise). Selling price
    table.integer('mrp').notNullable(); // paise. Printed price
    table.tinyint('sort_order').notNullable().defaultTo(0);
    table.boolean('active').notNullable().defaultTo(true); // false = no longer sold
    table.index(['product_id', 'sort_order']);
    // MySQL itself refuses a wrong price, even if a bug in our code tries to save one.
    table.check('?? > 0', ['price'], 'product_packs_price_positive');
    table.check('?? >= ??', ['mrp', 'price'], 'product_packs_mrp_not_below_price');
  });
}

// Undo in the opposite order: a table can only go once nothing points at it.
export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('product_packs');
  await knex.schema.dropTable('products');
  await knex.schema.dropTable('subcategory_categories');
  await knex.schema.dropTable('subcategories');
  await knex.schema.dropTable('categories');
}
