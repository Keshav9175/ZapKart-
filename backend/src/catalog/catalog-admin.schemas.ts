import { z } from 'zod';
import { factSchema } from './catalog.schemas.js';

/*
 * Editing the catalogue from the admin panel (Phase 4). The same rules as the admin's forms,
 * so a check that passes there passes here, and the docs show exactly what is accepted.
 * Categories, sub-categories and products are named by their slug (stable: renaming keeps it).
 * Pack sizes are named by their number id, because they have no slug.
 */

/* ---------- Pieces ---------- */

const text = (min: number, max: number, empty: string) => z.string().trim().min(min, empty).max(max, `Use at most ${max} characters`);
const slug = z.string().regex(/^[a-z0-9-]{1,120}$/, 'Not a valid slug');

/**
 * A photo: one of the design's own photos ("images/products/milk.webp", served by the website),
 * or one uploaded through POST /admin/uploads (a full address ending in /uploads/products/<name>.webp).
 * No other web addresses: a product page must not load pictures from a site we don't control.
 */
export const photo = z
  .string()
  .trim()
  .max(500)
  .regex(
    /^(images\/[a-z0-9_\-/]+\.(webp|png|jpe?g|svg)|https?:\/\/[^\s"'<>]+\/uploads\/(products|categories)\/[a-z0-9-]+\.(webp|png|jpg))$/,
    'Upload the photo again.',
  )
  .nullable();

export const tints = ['mint', 'butter', 'peach', 'sky', 'lilac', 'rose', 'oat'] as const;
export const productStatuses = ['draft', 'live', 'archived'] as const;

/* ---------- Requests: categories ---------- */

export const categoryInputSchema = z.object({
  name: text(2, 80, 'Write a name.').meta({ example: 'Frozen food' }),
  shortName: text(2, 30, 'Write a short name.').optional().meta({ description: 'Label in the website’s menu. Leave out to use the name.' }),
  image: photo.optional(),
  icon: z.string().regex(/^[a-z-]{2,40}$/).nullable().optional().meta({ description: 'A lucide icon name, like "milk". Unknown names show a box.' }),
  tint: z.enum(tints).optional(),
});
export const categoryUpdateSchema = categoryInputSchema.partial().extend({
  active: z.boolean().optional().meta({ description: 'false = hidden from the website, with all its products.' }),
});
export const categoryOrderSchema = z.object({
  order: z.array(slug).min(1).max(200).meta({ description: 'Every category slug, in the new order.', example: ['produce', 'dairy', 'bakery'] }),
});

export const subcategoryInputSchema = z.object({
  name: text(2, 80, 'Write a name.').meta({ example: 'Ice cream' }),
  image: photo.optional(),
  categories: z.array(slug).min(1, 'Choose at least one category.').max(50).meta({ description: 'Slugs of the categories it shows in.', example: ['dairy'] }),
});
export const subcategoryUpdateSchema = subcategoryInputSchema.partial();

/* ---------- Requests: products ---------- */

export const packInputSchema = z
  .object({
    id: z.number().int().positive().optional().meta({ description: 'Leave out for a new size. Send it to change a size that exists.' }),
    label: text(1, 40, 'Write a size, like 500 g.').meta({ example: '500 g' }),
    quantity: z.number().int().positive().max(1_000_000).meta({ description: 'Amount in `unit`, for “price per 100 g”.', example: 500 }),
    unit: z.enum(['g', 'ml', 'pc']),
    price: z.number().int('Use whole paise.').positive('Add a price.').max(10_000_000).meta({ description: 'Paise. Selling price.', example: 2400 }),
    mrp: z.number().int('Use whole paise.').positive().max(10_000_000).meta({ description: 'Paise. Printed price. Not lower than the price.', example: 3000 }),
  })
  .refine((k) => k.mrp >= k.price, { message: 'MRP can’t be lower than the price.', path: ['mrp'] });

export const productInputSchema = z
  .object({
    name: text(2, 200, 'Write the product name.').meta({ example: 'Brown bread' }),
    brand: text(1, 100, 'Write the brand.').nullable().meta({ description: 'null for loose items.', example: 'Ovenly' }),
    diet: z.enum(['veg', 'non-veg']).nullable().meta({ description: 'null = not food.' }),
    category: slug.meta({ example: 'bakery' }),
    subcategory: slug.nullable().meta({ description: 'Must be one of the category’s sub-categories. A draft may leave it empty.', example: 'bread' }),
    image: photo,
    keywords: z.array(z.string().trim().toLowerCase().min(1).max(40).regex(/^[^,]+$/, 'A search word can’t have a comma.')).max(20).meta({ example: ['double roti'] }),
    description: z.string().trim().max(2000).meta({ description: 'The “About this product” text (MongoDB).' }),
    status: z.enum(['draft', 'live']).meta({ description: 'live = on sale now. To archive, use PATCH /admin/products/status.' }),
    packs: z.array(packInputSchema).min(1, 'Add at least one size.').max(10, 'Up to 10 sizes.'),
  })
  .superRefine((p, ctx) => {
    // Two sizes with the same name would look the same to shoppers and in the stock list
    const seen = new Set<string>();
    p.packs.forEach((k, i) => {
      const key = k.label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (seen.has(key)) ctx.addIssue({ code: 'custom', path: ['packs', i, 'label'], message: 'Two sizes have this name.' });
      seen.add(key);
    });
    if (p.status === 'live' && !p.subcategory) ctx.addIssue({ code: 'custom', path: ['subcategory'], message: 'Choose a sub-category.' });
  });

export const productStatusSchema = z.object({
  products: z.array(slug).min(1).max(200).meta({ example: ['brown-bread'] }),
  status: z.enum(productStatuses).meta({ description: 'archived = shoppers stop seeing it. draft = back from the archive, not on sale yet. live = on sale.' }),
});

/* ---------- Answers ---------- */

export const adminCategorySchema = z.object({
  id: z.number(),
  slug: z.string().meta({ example: 'dairy' }),
  name: z.string().meta({ example: 'Dairy & eggs' }),
  shortName: z.string().nullable(),
  image: z.string().nullable(),
  icon: z.string().nullable(),
  tint: z.enum(tints).nullable(),
  sortOrder: z.number(),
  active: z.boolean(),
});

export const adminSubcategorySchema = z.object({
  id: z.number(),
  slug: z.string().meta({ example: 'milk' }),
  name: z.string().meta({ example: 'Milk' }),
  image: z.string().nullable(),
  categories: z.array(z.string()).meta({ description: 'Category slugs', example: ['dairy'] }),
});

export const adminPackSchema = z.object({
  id: z.number().meta({ description: 'The packId used by stock, carts and orders', example: 72 }),
  label: z.string(),
  quantity: z.number(),
  unit: z.enum(['g', 'ml', 'pc']),
  price: z.number().meta({ description: 'Paise' }),
  mrp: z.number().meta({ description: 'Paise' }),
});

export const adminProductSchema = z.object({
  id: z.number(),
  slug: z.string().meta({ example: 'brown-bread' }),
  name: z.string(),
  brand: z.string().nullable(),
  diet: z.enum(['veg', 'non-veg']).nullable(),
  category: z.string().meta({ description: 'Category slug' }),
  subcategory: z.string().nullable().meta({ description: 'Sub-category slug' }),
  image: z.string().nullable(),
  keywords: z.array(z.string()),
  status: z.enum(productStatuses),
  rating: z.number(),
  ratingCount: z.number(),
  version: z.number().meta({ description: 'Goes up by 1 on every save.' }),
  description: z.string(),
  highlights: z.array(z.string()),
  facts: z.array(factSchema),
  packs: z.array(adminPackSchema).meta({ description: 'Sizes on sale, in order. Removed sizes are not listed.' }),
  updatedAt: z.string(),
});

export const adminCatalogSchema = z.object({
  categories: z.array(adminCategorySchema),
  subcategories: z.array(adminSubcategorySchema),
  products: z.array(adminProductSchema),
});

export const uploadResultSchema = z.object({
  url: z.string().meta({ example: 'http://localhost:8080/uploads/products/0b6f2c7e-6a4c-4d55-9c1e-2f7f3c1d9a10.webp' }),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;
export type CategoryOrder = z.infer<typeof categoryOrderSchema>;
export type SubcategoryInput = z.infer<typeof subcategoryInputSchema>;
export type SubcategoryUpdate = z.infer<typeof subcategoryUpdateSchema>;
export type PackInput = z.infer<typeof packInputSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type ProductStatusBody = z.infer<typeof productStatusSchema>;
export type AdminCategory = z.infer<typeof adminCategorySchema>;
export type AdminSubcategory = z.infer<typeof adminSubcategorySchema>;
export type AdminProduct = z.infer<typeof adminProductSchema>;
export type AdminCatalog = z.infer<typeof adminCatalogSchema>;
