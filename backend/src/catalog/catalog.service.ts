import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Model } from 'mongoose';
import { MYSQL } from '../database/mysql.provider.js';
import { ProductContent } from './product-content.schema.js';

/* ---------- What the website receives (the same names the website's types use) ---------- */

export interface CategoryView {
  id: string; // the slug: "dairy"
  name: string;
  shortName: string | null;
  image: string | null;
  icon: string | null;
  tint: string | null;
  subcategories: string[]; // shelf names, in order
}

export interface PackView {
  id: number;
  label: string;
  quantity: number;
  unit: 'g' | 'ml' | 'pc';
  price: number; // paise
  mrp: number; // paise
}

export interface ProductView {
  id: string; // the slug: "milk"
  name: string;
  brand: string | null;
  categoryId: string; // category slug
  subcategory: string | null; // shelf name
  image: string | null;
  diet: 'veg' | 'non-veg' | null;
  keywords: string[];
  rating: number;
  ratingCount: number;
  packs: PackView[];
}

export interface ProductContentView {
  description: string;
  highlights: string[];
  facts: { term: string; detail: string }[];
  images: string[];
}

/* ---------- Rows exactly as MySQL gives them back ---------- */

interface CategoryRow {
  id: number;
  slug: string;
  name: string;
  short_name: string | null;
  image_url: string | null;
  icon: string | null;
  tint: string | null;
}

interface ShelfRow {
  category_id: number;
  name: string;
}

interface ProductRow {
  id: number;
  slug: string;
  name: string;
  brand: string | null;
  category_slug: string;
  subcategory: string | null;
  image_url: string | null;
  diet: 'veg' | 'non-veg' | null;
  keywords: string | null;
  rating_avg: string; // MySQL DECIMAL comes back as text: "4.3"
  rating_count: number;
}

interface PackRow {
  id: number;
  product_id: number;
  label: string;
  quantity: number;
  unit: 'g' | 'ml' | 'pc';
  price: number;
  mrp: number;
}

/** Reads the catalogue. Prices and lists come from MySQL, the long product text from MongoDB. */
@Injectable()
export class CatalogService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectModel(ProductContent.name) private readonly content: Model<ProductContent>,
  ) {}

  /**
   * Everything the website needs when it starts: active categories, live products and their packs.
   * Four queries at the same time, however many products there are (not one query per product).
   */
  async getCatalog(): Promise<{ categories: CategoryView[]; products: ProductView[] }> {
    const [categoryRows, shelfRows, productRows, packRows] = await Promise.all([
      this.db('categories')
        .where({ active: true })
        .orderBy('sort_order')
        .select<CategoryRow[]>('id', 'slug', 'name', 'short_name', 'image_url', 'icon', 'tint'),

      this.db('subcategory_categories as sc')
        .join('subcategories as s', 's.id', 'sc.subcategory_id')
        .orderBy('s.sort_order')
        .select<ShelfRow[]>('sc.category_id', 's.name'),

      this.db('products as p')
        .join('categories as c', 'c.id', 'p.category_id')
        .leftJoin('subcategories as s', 's.id', 'p.subcategory_id') // left join: a product may have no shelf
        .where({ 'p.status': 'live', 'c.active': true })
        .orderBy('p.id')
        .select<ProductRow[]>(
          'p.id', 'p.slug', 'p.name', 'p.brand', 'c.slug as category_slug', 's.name as subcategory',
          'p.image_url', 'p.diet', 'p.keywords', 'p.rating_avg', 'p.rating_count',
        ),

      this.db('product_packs as k')
        .join('products as p', 'p.id', 'k.product_id')
        .where({ 'k.active': true, 'p.status': 'live' })
        .orderBy(['k.product_id', 'k.sort_order'])
        .select<PackRow[]>('k.id', 'k.product_id', 'k.label', 'k.quantity', 'k.unit', 'k.price', 'k.mrp'),
    ]);

    // Group shelves by category id, and packs by product id, so each lookup below is instant.
    const shelvesOf = new Map<number, string[]>();
    for (const shelf of shelfRows) {
      shelvesOf.set(shelf.category_id, [...(shelvesOf.get(shelf.category_id) ?? []), shelf.name]);
    }
    const packsOf = new Map<number, PackView[]>();
    for (const pack of packRows) {
      const view: PackView = { id: Number(pack.id), label: pack.label, quantity: pack.quantity, unit: pack.unit, price: pack.price, mrp: pack.mrp };
      packsOf.set(Number(pack.product_id), [...(packsOf.get(Number(pack.product_id)) ?? []), view]);
    }

    const categories = categoryRows.map((row) => ({
      id: row.slug,
      name: row.name,
      shortName: row.short_name,
      image: row.image_url,
      icon: row.icon,
      tint: row.tint,
      subcategories: shelvesOf.get(row.id) ?? [],
    }));

    const products = productRows
      // A product with no pack on sale can't be bought, so the website doesn't get it.
      .filter((row) => packsOf.has(Number(row.id)))
      .map((row) => ({
        id: row.slug,
        name: row.name,
        brand: row.brand,
        categoryId: row.category_slug,
        subcategory: row.subcategory,
        image: row.image_url,
        diet: row.diet,
        keywords: row.keywords ? row.keywords.split(',') : [],
        rating: Number(row.rating_avg),
        ratingCount: row.rating_count,
        packs: packsOf.get(Number(row.id))!,
      }));

    return { categories, products };
  }

  /** The "About this product" part of one product page. */
  async getContent(slug: string): Promise<ProductContentView> {
    // 1. MySQL: is there a live product with this slug? Its id links to MongoDB.
    const product = await this.db('products').where({ slug, status: 'live' }).first<{ id: number } | undefined>('id');
    if (!product) throw new NotFoundException({ code: 'NO_PRODUCT', message: 'We can’t find this product.' });

    // 2. MongoDB: its text. lean() = a plain object, faster than a full Mongoose document.
    const content = await this.content.findOne({ productId: Number(product.id) }).lean();

    // No document yet? The page still works, just without a description.
    return {
      description: content?.description ?? '',
      highlights: content?.highlights ?? [],
      facts: content?.facts.map(({ term, detail }) => ({ term, detail })) ?? [],
      images: content?.images ?? [],
    };
  }
}
