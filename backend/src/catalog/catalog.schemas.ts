import { z } from 'zod';

/* What the catalogue routes send back. The types below come from these schemas, and so do the Swagger docs. */

export const categoryViewSchema = z.object({
  id: z.string().meta({ description: 'The slug', example: 'dairy' }),
  name: z.string().meta({ example: 'Dairy & eggs' }),
  shortName: z.string().nullable().meta({ example: 'Dairy & eggs' }),
  image: z.string().nullable().meta({ example: 'images/categories/dairy.webp' }),
  icon: z.string().nullable().meta({ description: 'lucide icon name', example: 'milk' }),
  tint: z.string().nullable().meta({ example: 'sky' }),
  subcategories: z.array(z.string()).meta({ description: 'Shelf names, in order', example: ['Milk', 'Curd & paneer'] }),
});

export const packViewSchema = z.object({
  id: z.number().meta({ description: 'The packId used by carts and orders', example: 72 }),
  label: z.string().meta({ example: '500 ml' }),
  quantity: z.number().meta({ example: 500 }),
  unit: z.enum(['g', 'ml', 'pc']),
  price: z.number().meta({ description: 'Paise', example: 2800 }),
  mrp: z.number().meta({ description: 'Paise', example: 2900 }),
});

export const productViewSchema = z.object({
  id: z.string().meta({ description: 'The slug', example: 'milk' }),
  name: z.string().meta({ example: 'Toned milk' }),
  brand: z.string().nullable().meta({ example: 'Morningfold' }),
  categoryId: z.string().meta({ description: 'Category slug', example: 'dairy' }),
  subcategory: z.string().nullable().meta({ example: 'Milk' }),
  image: z.string().nullable().meta({ example: 'images/products/milk.webp' }),
  diet: z.enum(['veg', 'non-veg']).nullable(),
  keywords: z.array(z.string()).meta({ example: ['doodh', 'chai'] }),
  rating: z.number().meta({ example: 4.6 }),
  ratingCount: z.number().meta({ example: 5120 }),
  packs: z.array(packViewSchema),
});

export const catalogSchema = z.object({
  categories: z.array(categoryViewSchema),
  products: z.array(productViewSchema),
});

export const factSchema = z.object({
  term: z.string().meta({ example: 'Shelf life' }),
  detail: z.string().meta({ example: '2 days' }),
});

export const productContentViewSchema = z.object({
  description: z.string(),
  highlights: z.array(z.string()),
  facts: z.array(factSchema),
  images: z.array(z.string()),
});

export type CategoryView = z.infer<typeof categoryViewSchema>;
export type PackView = z.infer<typeof packViewSchema>;
export type ProductView = z.infer<typeof productViewSchema>;
export type ProductContentView = z.infer<typeof productContentViewSchema>;
