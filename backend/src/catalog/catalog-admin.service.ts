import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Model } from 'mongoose';
import type { StaffPrincipal } from '../access/access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import type { Env } from '../config/env.js';
import { MYSQL } from '../database/mysql.provider.js';
import type {
  AdminCatalog, AdminCategory, AdminProduct, AdminSubcategory, CategoryInput, CategoryOrder, CategoryUpdate, PackInput,
  ProductInput, ProductStatusBody, SubcategoryInput, SubcategoryUpdate,
} from './catalog-admin.schemas.js';
import { ProductContent } from './product-content.schema.js';

type Db = Knex | Knex.Transaction;

/* ---------- Rows exactly as MySQL gives them back ---------- */

interface CategoryRow { id: number; slug: string; name: string; short_name: string | null; image_url: string | null; icon: string | null; tint: AdminCategory['tint']; sort_order: number; active: number }
interface SubcategoryRow { id: number; slug: string; name: string; image_url: string | null }
interface ProductRow {
  id: number; slug: string; name: string; brand: string | null; diet: 'veg' | 'non-veg' | null; category_id: number; category: string;
  subcategory_id: number | null; subcategory: string | null; image_url: string | null; keywords: string | null;
  status: AdminProduct['status']; rating_avg: string; rating_count: number; version: number; updated_at: Date;
}
interface PackRow { id: number; product_id: number; label: string; quantity: number; unit: 'g' | 'ml' | 'pc'; price: number; mrp: number; active: number; sort_order: number }

/** "Curd & paneer" → "curd-and-paneer" (the same as the seeds). */
const slugify = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'item';
/** "1 kg" → "1-kg": how the admin and the website tell sizes of one product apart. */
const packKey = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
/** "1 product", "3 products". */
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const noProduct = () => new NotFoundException({ code: 'NO_PRODUCT', message: 'We can’t find this product.' });
const noCategory = (field = 'category') => new BadRequestException({ code: 'NO_CATEGORY', field, message: 'This category doesn’t exist any more. Reload the page.' });

/**
 * Changing the catalogue from the admin panel: categories, sub-categories, products and their sizes.
 * Prices and lists are in MySQL; a product's long text is in MongoDB (product_content).
 * Every change is written to the activity log.
 */
@Injectable()
export class CatalogAdminService {
  private readonly logger = new Logger('CatalogAdmin');

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectModel(ProductContent.name) private readonly content: Model<ProductContent>,
    private readonly activity: ActivityService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /* ================================================================ reading */

  /** Everything the admin's Products and Categories pages need, drafts and archived products included. */
  async getCatalog(): Promise<AdminCatalog> {
    const [categories, subcategories, products] = await Promise.all([this.listCategories(), this.listSubcategories(), this.listProducts()]);
    return { categories, subcategories, products };
  }

  private async listCategories(db: Db = this.db): Promise<AdminCategory[]> {
    const rows = await db('categories').orderBy(['sort_order', 'id']).select<CategoryRow[]>('id', 'slug', 'name', 'short_name', 'image_url', 'icon', 'tint', 'sort_order', 'active');
    return rows.map((c) => ({
      id: Number(c.id), slug: c.slug, name: c.name, shortName: c.short_name, image: c.image_url, icon: c.icon, tint: c.tint, sortOrder: c.sort_order, active: Boolean(c.active),
    }));
  }

  private async listSubcategories(db: Db = this.db, onlySlug?: string): Promise<AdminSubcategory[]> {
    const rows = await db('subcategories').modify((q) => { if (onlySlug) q.where({ slug: onlySlug }); }).orderBy(['sort_order', 'id']).select<SubcategoryRow[]>('id', 'slug', 'name', 'image_url');
    const links = rows.length
      ? await db('subcategory_categories as sc').join('categories as c', 'c.id', 'sc.category_id').whereIn('sc.subcategory_id', rows.map((r) => r.id))
        .orderBy('c.sort_order').select<{ subcategory_id: number; slug: string }[]>('sc.subcategory_id', 'c.slug')
      : [];
    return rows.map((s) => ({
      id: Number(s.id), slug: s.slug, name: s.name, image: s.image_url,
      categories: links.filter((l) => Number(l.subcategory_id) === Number(s.id)).map((l) => l.slug),
    }));
  }

  /** Products with their sizes on sale and their text. Three queries in all, however many products. */
  private async listProducts(onlySlugs?: string[]): Promise<AdminProduct[]> {
    const rows = await this.db('products as p')
      .join('categories as c', 'c.id', 'p.category_id')
      .leftJoin('subcategories as s', 's.id', 'p.subcategory_id')
      .modify((q) => { if (onlySlugs) q.whereIn('p.slug', onlySlugs); })
      .orderBy('p.id', 'desc') // newest first, like the admin's list
      .select<ProductRow[]>(
        'p.id', 'p.slug', 'p.name', 'p.brand', 'p.diet', 'p.category_id', 'c.slug as category', 'p.subcategory_id', 's.slug as subcategory',
        'p.image_url', 'p.keywords', 'p.status', 'p.rating_avg', 'p.rating_count', 'p.version', 'p.updated_at',
      );
    if (!rows.length) return [];
    const ids = rows.map((r) => Number(r.id));
    const [packs, texts] = await Promise.all([
      this.db('product_packs').whereIn('product_id', ids).where({ active: true }).orderBy(['product_id', 'sort_order'])
        .select<PackRow[]>('id', 'product_id', 'label', 'quantity', 'unit', 'price', 'mrp'),
      this.content.find({ productId: { $in: ids } }).lean(),
    ]);
    const textOf = new Map(texts.map((t) => [t.productId, t]));
    return rows.map((r) => {
      const text = textOf.get(Number(r.id));
      return {
        id: Number(r.id), slug: r.slug, name: r.name, brand: r.brand, diet: r.diet, category: r.category, subcategory: r.subcategory,
        image: r.image_url, keywords: r.keywords ? r.keywords.split(',') : [], status: r.status,
        rating: Number(r.rating_avg), ratingCount: r.rating_count, version: r.version,
        description: text?.description ?? '', highlights: text?.highlights ?? [], facts: text?.facts.map(({ term, detail }) => ({ term, detail })) ?? [],
        packs: packs.filter((k) => Number(k.product_id) === Number(r.id))
          .map((k) => ({ id: Number(k.id), label: k.label, quantity: k.quantity, unit: k.unit, price: k.price, mrp: k.mrp })),
        updatedAt: new Date(r.updated_at).toISOString(),
      };
    });
  }

  async getProduct(slug: string): Promise<AdminProduct> {
    const [product] = await this.listProducts([slug]);
    if (!product) throw noProduct();
    return product;
  }

  /* ================================================================ helpers */

  /** Photos must be the design's own, or ones uploaded to this API. */
  private checkPhoto(image: string | null | undefined, field = 'image') {
    if (!image || image.startsWith('images/')) return;
    if (!image.startsWith(`${this.config.get('PUBLIC_API_URL', { infer: true })}/uploads/`)) {
      throw new BadRequestException({ code: 'INVALID_INPUT', field, message: 'Upload the photo again.' });
    }
  }

  /** "milk", then "milk-2", "milk-3"... the first slug nobody has yet. */
  private async uniqueSlug(db: Db, table: 'categories' | 'subcategories' | 'products', name: string) {
    const base = slugify(name);
    const taken = new Set(await db(table).where('slug', 'like', `${base}%`).pluck<string[]>('slug'));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  /** Names are compared without caring about capitals (MySQL's default collation does that). */
  private async checkName(db: Db, table: 'categories' | 'subcategories' | 'products', name: string, exceptId?: number) {
    const same = await db(table).where({ name }).modify((q) => { if (exceptId) q.whereNot({ id: exceptId }); }).first('id');
    if (same) {
      const what = { categories: 'A category', subcategories: 'A sub-category', products: 'A product' }[table];
      throw new ConflictException({ code: 'NAME_TAKEN', field: 'name', message: `${what} with this name already exists.` });
    }
  }

  private async categoryBySlug(db: Db, slug: string, field?: string) {
    const row = await db('categories').where({ slug }).first<CategoryRow | undefined>('id', 'slug', 'name');
    if (!row) throw field ? noCategory(field) : new NotFoundException({ code: 'NO_CATEGORY', message: 'We can’t find this category.' });
    return row;
  }

  private async subcategoryBySlug(db: Db, slug: string) {
    const row = await db('subcategories').where({ slug }).first<SubcategoryRow | undefined>('id', 'slug', 'name', 'image_url');
    if (!row) throw new NotFoundException({ code: 'NO_SUBCATEGORY', message: 'We can’t find this sub-category.' });
    return row;
  }

  /**
   * Every store gets a shelf row (stock 0) for each size of these products that it doesn't have yet.
   * One statement. ON DUPLICATE KEY keeps the rows that exist exactly as they are.
   */
  private async fillShelves(db: Db, productIds: number[]) {
    if (!productIds.length) return;
    await db.raw(
      `INSERT INTO inventory (store_id, pack_id, product_id, stock, reorder_at)
       SELECT s.id, k.id, k.product_id, 0, 5
       FROM stores s JOIN product_packs k ON k.active = 1 AND k.product_id IN (${productIds.map(() => '?').join(', ')})
       ON DUPLICATE KEY UPDATE stock = inventory.stock`,
      productIds,
    );
  }

  /** The long text lives in MongoDB. upsert = make the document if this product has none yet. */
  private async saveText(productId: number, description: string) {
    await this.content.updateOne({ productId }, { $set: { description } }, { upsert: true });
  }

  /* ================================================================ categories */

  async createCategory(body: CategoryInput, viewer: StaffPrincipal): Promise<AdminCategory> {
    this.checkPhoto(body.image);
    const id = await this.db.transaction(async (trx) => {
      await this.checkName(trx, 'categories', body.name);
      const last = await trx('categories').max<{ top: number | null }>('sort_order as top').first();
      const [id] = await trx('categories').insert({
        slug: await this.uniqueSlug(trx, 'categories', body.name), name: body.name, short_name: body.shortName ?? body.name,
        image_url: body.image ?? null, icon: body.icon ?? null, tint: body.tint ?? 'mint', sort_order: (last?.top ?? -1) + 1, active: true,
      });
      return Number(id);
    });
    await this.activity.log({ by: viewer, area: 'products', text: `Added the category ${body.name}`, target: { type: 'category', id } });
    return (await this.listCategories()).find((c) => c.id === id)!;
  }

  async updateCategory(slug: string, body: CategoryUpdate, viewer: StaffPrincipal): Promise<AdminCategory> {
    this.checkPhoto(body.image);
    const before = await this.categoryBySlug(this.db, slug);
    const row: Record<string, unknown> = {};
    if (body.name !== undefined) row.name = body.name;
    if (body.shortName !== undefined) row.short_name = body.shortName;
    if (body.image !== undefined) row.image_url = body.image;
    if (body.icon !== undefined) row.icon = body.icon;
    if (body.tint !== undefined) row.tint = body.tint;
    if (body.active !== undefined) row.active = body.active;
    if (Object.keys(row).length) {
      await this.db.transaction(async (trx) => {
        if (body.name && body.name !== before.name) await this.checkName(trx, 'categories', body.name, before.id);
        await trx('categories').where({ id: before.id }).update(row);
      });
      const name = body.name ?? before.name;
      const text = body.active === false ? `Hid the category ${name} from the website`
        : body.active === true ? `Showed the category ${name} on the website again`
        : body.name && body.name !== before.name ? `Renamed the category ${before.name} to ${body.name}`
        : `Updated the category ${name}`;
      await this.activity.log({ by: viewer, area: 'products', text, target: { type: 'category', id: Number(before.id) } });
    }
    return (await this.listCategories()).find((c) => c.slug === slug)!;
  }

  /** The order of the aisles on the website. The list must name every category once. */
  async orderCategories(body: CategoryOrder, viewer: StaffPrincipal): Promise<AdminCategory[]> {
    await this.db.transaction(async (trx) => {
      const all = await trx('categories').select<{ id: number; slug: string }[]>('id', 'slug');
      const sent = new Set(body.order);
      if (sent.size !== body.order.length || all.length !== body.order.length || all.some((c) => !sent.has(c.slug))) {
        throw new BadRequestException({ code: 'INVALID_INPUT', field: 'order', message: 'The categories changed in the meantime. Reload the page and try again.' });
      }
      const idOf = new Map(all.map((c) => [c.slug, c.id]));
      for (const [index, slug] of body.order.entries()) await trx('categories').where({ id: idOf.get(slug) }).update({ sort_order: index });
    });
    await this.activity.log({ by: viewer, area: 'products', text: 'Changed the order of the categories' });
    return this.listCategories();
  }

  /** Only an empty category can go: no sub-categories linked, no products (archived ones count: they still point at it). */
  async deleteCategory(slug: string, viewer: StaffPrincipal): Promise<void> {
    const category = await this.categoryBySlug(this.db, slug);
    await this.db.transaction(async (trx) => {
      const [{ subs }] = await trx('subcategory_categories').where({ category_id: category.id }).count<{ subs: number }[]>('* as subs');
      const [{ products }] = await trx('products').where({ category_id: category.id }).count<{ products: number }[]>('* as products');
      const [{ offers }] = await trx('coupon_categories').where({ category_id: category.id }).count<{ offers: number }[]>('* as offers');
      if (Number(subs) || Number(products) || Number(offers)) {
        const uses = [
          Number(subs) && count(Number(subs), 'sub-category'),
          Number(products) && `${count(Number(products), 'product')} (archived ones count too)`,
          Number(offers) && `${count(Number(offers), 'offer')} limited to it`,
        ].filter(Boolean);
        throw new ConflictException({ code: 'IN_USE', message: `${category.name} still has ${uses.join(' and ')}. Move or delete them first.` });
      }
      await trx('categories').where({ id: category.id }).del();
    });
    await this.activity.log({ by: viewer, area: 'products', text: `Deleted the category ${category.name}` });
  }

  /* ================================================================ sub-categories */

  private async categoryIds(db: Db, slugs: string[]) {
    const rows = await db('categories').whereIn('slug', slugs).select<{ id: number; slug: string; name: string }[]>('id', 'slug', 'name');
    if (rows.length !== new Set(slugs).size) throw noCategory('categories');
    return rows;
  }

  async createSubcategory(body: SubcategoryInput, viewer: StaffPrincipal): Promise<AdminSubcategory> {
    this.checkPhoto(body.image);
    const slug = await this.db.transaction(async (trx) => {
      await this.checkName(trx, 'subcategories', body.name);
      const categories = await this.categoryIds(trx, body.categories!);
      const last = await trx('subcategories').max<{ top: number | null }>('sort_order as top').first();
      const slug = await this.uniqueSlug(trx, 'subcategories', body.name);
      const [id] = await trx('subcategories').insert({ slug, name: body.name, image_url: body.image ?? null, sort_order: (last?.top ?? -1) + 1 });
      await trx('subcategory_categories').insert(categories.map((c) => ({ subcategory_id: id, category_id: c.id })));
      return slug;
    });
    const [sub] = await this.listSubcategories(this.db, slug);
    await this.activity.log({ by: viewer, area: 'products', text: `Added the sub-category ${body.name}`, target: { type: 'subcategory', id: sub.id } });
    return sub;
  }

  async updateSubcategory(slug: string, body: SubcategoryUpdate, viewer: StaffPrincipal): Promise<AdminSubcategory> {
    this.checkPhoto(body.image);
    const before = await this.subcategoryBySlug(this.db, slug);
    await this.db.transaction(async (trx) => {
      if (body.name && body.name !== before.name) await this.checkName(trx, 'subcategories', body.name, before.id);
      const row: Record<string, unknown> = {};
      if (body.name !== undefined) row.name = body.name;
      if (body.image !== undefined) row.image_url = body.image;
      if (Object.keys(row).length) await trx('subcategories').where({ id: before.id }).update(row);

      if (body.categories) {
        const wanted = await this.categoryIds(trx, body.categories);
        const now = await trx('subcategory_categories').where({ subcategory_id: before.id }).pluck<number[]>('category_id');
        const removed = now.map(Number).filter((id) => !wanted.some((c) => Number(c.id) === id));
        // A product sits in one category and one of its sub-categories. Unlinking would leave it nowhere.
        if (removed.length) {
          const used = await trx('products as p').join('categories as c', 'c.id', 'p.category_id')
            .where('p.subcategory_id', before.id).whereIn('p.category_id', removed)
            .groupBy('c.id', 'c.name').select<{ name: string; n: number }[]>('c.name', trx.raw('COUNT(*) as n'));
          if (used.length) {
            const where = used.map((u) => `${count(Number(u.n), 'product')} in ${u.name}`).join(' and ');
            throw new ConflictException({ code: 'IN_USE', field: 'categories', message: `${where} still ${used.length === 1 && Number(used[0].n) === 1 ? 'uses' : 'use'} it (archived ones count too).` });
          }
          await trx('subcategory_categories').where({ subcategory_id: before.id }).whereIn('category_id', removed).del();
        }
        const added = wanted.filter((c) => !now.map(Number).includes(Number(c.id)));
        if (added.length) await trx('subcategory_categories').insert(added.map((c) => ({ subcategory_id: before.id, category_id: c.id })));
      }
    });
    const name = body.name ?? before.name;
    await this.activity.log({
      by: viewer, area: 'products', target: { type: 'subcategory', id: Number(before.id) },
      text: body.name && body.name !== before.name ? `Renamed the sub-category ${before.name} to ${body.name}` : `Updated the sub-category ${name}`,
    });
    const [sub] = await this.listSubcategories(this.db, slug);
    return sub;
  }

  async deleteSubcategory(slug: string, viewer: StaffPrincipal): Promise<void> {
    const sub = await this.subcategoryBySlug(this.db, slug);
    await this.db.transaction(async (trx) => {
      const [{ n }] = await trx('products').where({ subcategory_id: sub.id }).count<{ n: number }[]>('* as n');
      if (Number(n)) throw new ConflictException({ code: 'IN_USE', message: `${count(Number(n), 'product')} still ${Number(n) === 1 ? 'uses' : 'use'} ${sub.name} (archived ones count too). Move them first.` });
      await trx('subcategories').where({ id: sub.id }).del(); // its links go with it (ON DELETE CASCADE)
    });
    await this.activity.log({ by: viewer, area: 'products', text: `Deleted the sub-category ${sub.name}` });
  }

  /* ================================================================ products */

  /** The columns a product form fills. Checks that the sub-category really belongs to the category. */
  private async productColumns(db: Db, body: ProductInput) {
    const category = await this.categoryBySlug(db, body.category, 'category');
    let subcategoryId: number | null = null;
    if (body.subcategory) {
      const link = await db('subcategories as s').join('subcategory_categories as sc', 'sc.subcategory_id', 's.id')
        .where({ 's.slug': body.subcategory, 'sc.category_id': category.id }).first<{ id: number } | undefined>('s.id');
      if (!link) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'subcategory', message: 'This sub-category is not in that category.' });
      subcategoryId = Number(link.id);
    }
    const keywords = [...new Set(body.keywords)].join(',');
    if (keywords.length > 500) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'keywords', message: 'Too many search words. Remove a few.' });
    return {
      name: body.name, brand: body.brand, diet: body.diet, category_id: category.id, subcategory_id: subcategoryId,
      image_url: body.image, keywords: keywords || null, status: body.status,
    };
  }

  private packColumns(k: PackInput, sortOrder: number) {
    return { label: k.label, quantity: k.quantity, unit: k.unit, price: k.price, mrp: k.mrp, sort_order: sortOrder, active: true };
  }

  async createProduct(body: ProductInput, viewer: StaffPrincipal): Promise<AdminProduct> {
    this.checkPhoto(body.image);
    if (body.packs.some((k) => k.id)) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'packs', message: 'A new product has only new sizes.' });
    const { id, slug } = await this.db.transaction(async (trx) => {
      await this.checkName(trx, 'products', body.name);
      const slug = await this.uniqueSlug(trx, 'products', body.name);
      const [id] = await trx('products').insert({ slug, ...(await this.productColumns(trx, body)) });
      await trx('product_packs').insert(body.packs.map((k, i) => ({ product_id: id, ...this.packColumns(k, i) })));
      await this.fillShelves(trx, [Number(id)]);
      return { id: Number(id), slug };
    });
    // MySQL has the product now. If MongoDB fails, the product still exists, just without its text.
    try {
      await this.saveText(id, body.description);
    } catch (error) {
      this.logger.error(`Saved product ${slug}, but not its description: ${(error as Error).message}`);
    }
    await this.activity.log({ by: viewer, area: 'products', target: { type: 'product', id }, text: body.status === 'live' ? `Added ${body.name} and put it on sale` : `Added ${body.name} as a draft` });
    return this.getProduct(slug);
  }

  /** Saves the whole form. Sizes left out stop being sold (kept for past orders). A size added back gets its old row again. */
  async updateProduct(slug: string, body: ProductInput, viewer: StaffPrincipal): Promise<AdminProduct> {
    this.checkPhoto(body.image);
    const before = await this.getProduct(slug);
    if (before.status === 'archived' && !viewer.permissions.has('products.archive')) {
      throw new ForbiddenException({ code: 'NOT_ALLOWED', message: 'Only people who can archive products can bring one back.', missing: ['products.archive'] });
    }
    const ids = body.packs.map((k) => k.id).filter((x): x is number => x !== undefined);
    if (new Set(ids).size !== ids.length) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'packs', message: 'The same size is in the list twice.' });

    const changed = await this.db.transaction(async (trx) => {
      if (body.name !== before.name) await this.checkName(trx, 'products', body.name, before.id);
      await trx('products').where({ id: before.id }).update({ ...(await this.productColumns(trx, body)), version: trx.raw('version + 1') });

      const all = await trx('product_packs').where({ product_id: before.id }).select<PackRow[]>('id', 'label', 'price', 'mrp', 'active');
      const keep = new Set<number>();
      let added = 0;
      for (const [i, k] of body.packs.entries()) {
        // An id we know, or a size this product sold before under the same name: change that row.
        // So past orders, carts and stock rows of that size stay linked to it.
        const row = k.id !== undefined
          ? all.find((r) => Number(r.id) === k.id)
          : all.find((r) => packKey(r.label) === packKey(k.label) && !keep.has(Number(r.id)) && !ids.includes(Number(r.id)));
        if (k.id !== undefined && !row) throw new BadRequestException({ code: 'INVALID_INPUT', field: `packs.${i}.id`, message: 'This size is not part of the product. Reload the page.' });
        if (row) {
          await trx('product_packs').where({ id: row.id }).update(this.packColumns(k, i));
          keep.add(Number(row.id));
          if (!row.active) added += 1;
        } else {
          const [newId] = await trx('product_packs').insert({ product_id: before.id, ...this.packColumns(k, i) });
          keep.add(Number(newId));
          added += 1;
        }
      }
      const removed = all.filter((r) => r.active && !keep.has(Number(r.id))).map((r) => Number(r.id));
      if (removed.length) await trx('product_packs').whereIn('id', removed).update({ active: false });
      await this.fillShelves(trx, [before.id]);
      return { added, removed: removed.length };
    });
    await this.saveText(before.id, body.description);

    // One plain-English line for the activity log
    const parts: string[] = [];
    const detailsChanged = body.name !== before.name || body.brand !== before.brand || body.diet !== before.diet || body.category !== before.category
      || body.subcategory !== before.subcategory || body.description !== before.description || [...new Set(body.keywords)].join(',') !== before.keywords.join(',');
    if (detailsChanged) parts.push('details');
    if (body.image !== before.image) parts.push('photo');
    if (changed.added) parts.push(`added ${count(changed.added, 'size')}`);
    if (changed.removed) parts.push(`removed ${count(changed.removed, 'size')}`);
    if (body.packs.some((k) => { const old = before.packs.find((x) => x.id === k.id); return old && (old.price !== k.price || old.mrp !== k.mrp); })) parts.push('prices');
    if (body.packs.some((k) => { const old = before.packs.find((x) => x.id === k.id); return old && (old.label !== k.label || old.quantity !== k.quantity || old.unit !== k.unit); })) parts.push('sizes');
    const status = body.status === before.status ? '' : body.status === 'live' ? ' and put it on sale' : before.status === 'archived' ? ' and brought it back as a draft' : ' and moved it to drafts';
    await this.activity.log({ by: viewer, area: 'products', target: { type: 'product', id: before.id }, text: `Updated ${body.name}${parts.length ? `: ${parts.join(', ')}` : ''}${status}` });
    return this.getProduct(slug);
  }

  /** Archive, bring back (as a draft) or put on sale, one product or many. */
  async setProductStatus(body: ProductStatusBody, viewer: StaffPrincipal): Promise<AdminProduct[]> {
    const slugs = [...new Set(body.products)];
    const rows = await this.db('products as p').join('categories as c', 'c.id', 'p.category_id').whereIn('p.slug', slugs)
      .select<{ id: number; slug: string; name: string; status: string; subcategory_id: number | null }[]>('p.id', 'p.slug', 'p.name', 'p.status', 'p.subcategory_id');
    if (rows.length !== slugs.length) throw noProduct();

    if (body.status === 'live') {
      const withPacks = new Set((await this.db('product_packs').whereIn('product_id', rows.map((r) => r.id)).where({ active: true }).distinct<{ product_id: number }[]>('product_id')).map((r) => Number(r.product_id)));
      const notReady = rows.find((r) => !r.subcategory_id || !withPacks.has(Number(r.id)));
      if (notReady) throw new ConflictException({ code: 'NOT_READY', message: `${notReady.name} needs a sub-category and a size before it can go on sale. Open it to finish it.` });
    }

    const changing = rows.filter((r) => r.status !== body.status);
    if (changing.length) {
      await this.db.transaction(async (trx) => {
        await trx('products').whereIn('id', changing.map((r) => r.id)).update({ status: body.status, version: trx.raw('version + 1') });
        // Stores that opened while a product was archived have no shelf for it yet
        if (body.status !== 'archived') await this.fillShelves(trx, changing.map((r) => Number(r.id)));
      });
      const what = changing.length === 1 ? changing[0].name : count(changing.length, 'product');
      const verb = { archived: 'Archived', draft: 'Moved to drafts:', live: 'Put on sale:' }[body.status];
      await this.activity.log({
        by: viewer, area: 'products', text: `${verb} ${what}`,
        ...(changing.length === 1 && { target: { type: 'product', id: Number(changing[0].id) } }),
      });
    }
    return this.listProducts(slugs);
  }
}
