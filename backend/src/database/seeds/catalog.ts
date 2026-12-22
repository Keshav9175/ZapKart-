import { readFileSync } from 'node:fs';
import type { Knex } from 'knex';
import mongoose from 'mongoose';
import { checkSampleData } from '../sample-data.ts'; // .ts: knex runs this file directly with Node

// Fills the catalogue with the design's sample products (catalog.json, copied from the website's shop.ts).
// Run with: npm run db:seed. It EMPTIES the catalogue first, so only use it in development.

interface SeedCategory {
  slug: string;
  name: string;
  shortName: string;
  image: string;
  icon: string;
  tint: string;
  subcategories: string[];
}

interface SeedProduct {
  slug: string;
  name: string;
  brand: string | null;
  category: string; // category slug
  subcategory: string; // subcategory name
  image: string | null;
  diet: 'veg' | 'non-veg' | null;
  keywords: string[];
  packs: { label: string; quantity: number; unit: 'g' | 'ml' | 'pc'; price: number; mrp: number }[];
  description: string;
  highlights: string[];
  facts: { term: string; detail: string }[];
}

const data: { categories: SeedCategory[]; products: SeedProduct[] } = JSON.parse(
  readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'),
);

// "Curd & paneer" → "curd-and-paneer"
const slugify = (name: string) =>
  name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function seed(knex: Knex): Promise<void> {
  checkSampleData('products');
  // This seed empties the catalogue. Online it may only fill an empty shop, never wipe a filled one.
  // Both databases are looked at first, so a wrong MONGO_URI can't wipe another shop's texts and reviews.
  if (process.env.NODE_ENV === 'production') {
    await mongoose.connect(process.env.MONGO_URI!);
    const texts = await mongoose.connection.collection('product_content').countDocuments().finally(() => mongoose.disconnect());
    if (texts || await knex('products').first('id')) throw new Error('This shop already has products (in MySQL or MongoDB), so the sample products were not added.');
  }

  const productIds = new Map<string, number>(); // product slug → its new MySQL id, for MongoDB below

  // One transaction: if any insert fails, MySQL undoes all of them. Never half a catalogue.
  await knex.transaction(async (trx) => {
    // 1. Empty the catalogue. Children first: a pack can't exist without its product.
    await trx('inventory').del(); // stock rows point at packs; the stores seed fills them again
    await trx('product_packs').del();
    await trx('products').del();
    await trx('subcategory_categories').del();
    await trx('subcategories').del();
    await trx('categories').del();

    // 2. Categories, and the shelves inside each one.
    const categoryIds = new Map<string, number>(); // slug → id
    const subcategoryIds = new Map<string, number>(); // name → id
    for (const [index, category] of data.categories.entries()) {
      const [categoryId] = await trx('categories').insert({
        slug: category.slug,
        name: category.name,
        short_name: category.shortName,
        image_url: category.image,
        icon: category.icon,
        tint: category.tint,
        sort_order: index,
      });
      categoryIds.set(category.slug, categoryId);

      for (const [order, name] of category.subcategories.entries()) {
        let subcategoryId = subcategoryIds.get(name);
        if (!subcategoryId) {
          [subcategoryId] = await trx('subcategories').insert({ name, slug: slugify(name), sort_order: order });
          subcategoryIds.set(name, subcategoryId!);
        }
        await trx('subcategory_categories').insert({ subcategory_id: subcategoryId, category_id: categoryId });
      }
    }

    // 3. Products, each with its packs.
    for (const product of data.products) {
      const [productId] = await trx('products').insert({
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        category_id: categoryIds.get(product.category),
        subcategory_id: subcategoryIds.get(product.subcategory),
        image_url: product.image,
        diet: product.diet,
        keywords: product.keywords.join(','),
        status: 'live',
        // The stars come from the reviews (seeds/reviews.ts fills the sample ones)
        rating_avg: 0,
        rating_count: 0,
      });
      await trx('product_packs').insert(
        product.packs.map((pack, order) => ({
          product_id: productId,
          label: pack.label,
          quantity: pack.quantity,
          unit: pack.unit,
          price: pack.price,
          mrp: pack.mrp,
          sort_order: order,
        })),
      );
      productIds.set(product.slug, productId);
    }
  });

  // 4. MongoDB: the long text of each product page, linked to the new MySQL id.
  await mongoose.connect(process.env.MONGO_URI!);
  try {
    const content = mongoose.connection.collection('product_content');
    await content.deleteMany({});
    await mongoose.connection.collection('reviews').deleteMany({}); // they point at the old product ids
    await content.insertMany(
      data.products.map((product) => ({
        productId: productIds.get(product.slug),
        description: product.description,
        highlights: product.highlights,
        facts: product.facts,
        images: product.image ? [product.image] : [],
        attributes: {},
      })),
    );
  } finally {
    await mongoose.disconnect();
  }

  console.log(`Seeded ${data.categories.length} categories and ${data.products.length} products.`);
}
