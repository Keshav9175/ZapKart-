/**
 * Products, sizes, categories and photos, from the API (Phase 4).
 * Answers are turned into the shapes the design's screens already use (CatalogProduct, Category, SubCategory).
 * The API counts money in paise; the admin's forms use whole rupees, so prices are turned both ways here.
 */
import { api } from '@/api/client';
import { iconFor } from '@/data/catalog';
import type { Category, Fact, Tint } from '@/zapkart';
import type { CatalogProduct, SubCategory } from '@admin/data/types';
import { packKey } from './stores';

/* ------------------------------------------------------------ API shapes */

export interface ApiAdminCategory {
  id: number;
  slug: string;
  name: string;
  shortName: string | null;
  image: string | null;
  icon: string | null;
  tint: Tint | null;
  sortOrder: number;
  active: boolean;
}

export interface ApiAdminSubcategory {
  id: number;
  slug: string;
  name: string;
  image: string | null;
  /** Category slugs. */
  categories: string[];
}

export interface ApiAdminPack {
  id: number;
  label: string;
  quantity: number;
  unit: 'g' | 'ml' | 'pc';
  price: number;
  mrp: number;
}

export interface ApiAdminProduct {
  id: number;
  slug: string;
  name: string;
  brand: string | null;
  diet: 'veg' | 'non-veg' | null;
  category: string;
  subcategory: string | null;
  image: string | null;
  keywords: string[];
  status: CatalogProduct['status'];
  rating: number;
  ratingCount: number;
  version: number;
  description: string;
  highlights: string[];
  facts: Fact[];
  packs: ApiAdminPack[];
  updatedAt: string;
}

/* ------------------------------------------------------------ to the screens' shapes */

export const toSubCategory = (s: ApiAdminSubcategory): SubCategory => ({ id: s.slug, name: s.name, image: s.image ?? '', categoryIds: s.categories });

/** The page fills in `subcategories` (names) from the sub-category list. */
export const toCategory = (c: ApiAdminCategory): Category => ({
  id: c.slug, name: c.name, shortName: c.shortName ?? c.name, image: c.image ?? '', icon: iconFor(c.icon), tint: c.tint ?? 'oat', subcategories: [],
});

/** A product as the screens hold it. The screens name a sub-category by its name, the API by its slug. */
export const toProduct = (p: ApiAdminProduct, subs: SubCategory[]): CatalogProduct => ({
  id: p.slug,
  name: p.name,
  brand: p.brand ?? undefined,
  categoryId: p.category,
  subcategory: subs.find((s) => s.id === p.subcategory)?.name ?? '',
  image: p.image ?? undefined,
  diet: p.diet ?? undefined,
  keywords: p.keywords,
  rating: p.rating,
  ratingCount: p.ratingCount,
  description: p.description,
  highlights: p.highlights,
  facts: p.facts,
  status: p.status,
  // Stock is per store and lives in the inventory, not on the product
  packs: p.packs.map((k) => ({ id: packKey(k.label), dbId: k.id, label: k.label, quantity: k.quantity, unit: k.unit, price: k.price / 100, mrp: k.mrp / 100, stock: 0 })),
});

/* ------------------------------------------------------------ requests */

export interface ProductBody {
  name: string;
  brand: string | null;
  diet: 'veg' | 'non-veg' | null;
  category: string;
  subcategory: string | null;
  image: string | null;
  keywords: string[];
  description: string;
  status: 'draft' | 'live';
  packs: { id?: number; label: string; quantity: number; unit: 'g' | 'ml' | 'pc'; price: number; mrp: number }[];
}

/** The product form → what the API takes. Rupees → paise. */
export const productBody = (d: CatalogProduct, status: 'draft' | 'live', subs: SubCategory[]): ProductBody => ({
  name: d.name.trim(),
  brand: d.brand?.trim() || null,
  diet: d.diet ?? null,
  category: d.categoryId,
  subcategory: subs.find((s) => s.name === d.subcategory && s.categoryIds.includes(d.categoryId))?.id ?? null,
  image: d.image || null,
  keywords: d.keywords ?? [],
  description: d.description.trim(),
  status,
  packs: d.packs.map((k) => ({
    ...(k.dbId && { id: k.dbId }),
    label: k.label.trim(), quantity: Math.max(1, Math.round(k.quantity) || 1), unit: k.unit, price: Math.round(k.price * 100), mrp: Math.round(k.mrp * 100),
  })),
});

export interface Catalog {
  products: CatalogProduct[];
  categories: Category[];
  subCategories: SubCategory[];
}

/** Everything the Products and Categories pages need: drafts, archived products and hidden categories too. */
export const getAdminCatalog = () =>
  api<{ categories: ApiAdminCategory[]; subcategories: ApiAdminSubcategory[]; products: ApiAdminProduct[] }>('/admin/catalog').then((c): Catalog => {
    const subCategories = c.subcategories.map(toSubCategory);
    return { subCategories, categories: c.categories.map(toCategory), products: c.products.map((p) => toProduct(p, subCategories)) };
  });

export const createProduct = (body: ProductBody, subs: SubCategory[]) => api<ApiAdminProduct>('/admin/products', { method: 'POST', body }).then((p) => toProduct(p, subs));
export const updateProduct = (slug: string, body: ProductBody, subs: SubCategory[]) =>
  api<ApiAdminProduct>(`/admin/products/${encodeURIComponent(slug)}`, { method: 'PUT', body }).then((p) => toProduct(p, subs));
export const setProductStatus = (slugs: string[], status: CatalogProduct['status'], subs: SubCategory[]) =>
  api<ApiAdminProduct[]>('/admin/products/status', { method: 'PATCH', body: { products: slugs, status } }).then((list) => list.map((p) => toProduct(p, subs)));

export const createCategory = (body: { name: string; image: string | null }) => api<ApiAdminCategory>('/admin/categories', { method: 'POST', body }).then(toCategory);
export const updateCategory = (slug: string, body: { name?: string; shortName?: string; image?: string | null }) =>
  api<ApiAdminCategory>(`/admin/categories/${encodeURIComponent(slug)}`, { method: 'PATCH', body }).then(toCategory);
export const orderCategories = (slugs: string[]) => api<ApiAdminCategory[]>('/admin/categories/order', { method: 'PUT', body: { order: slugs } }).then((list) => list.map(toCategory));
export const deleteCategory = (slug: string) => api<void>(`/admin/categories/${encodeURIComponent(slug)}`, { method: 'DELETE' });

export const createSubCategory = (body: { name: string; image: string | null; categories: string[] }) =>
  api<ApiAdminSubcategory>('/admin/subcategories', { method: 'POST', body }).then(toSubCategory);
export const updateSubCategory = (slug: string, body: { name?: string; image?: string | null; categories?: string[] }) =>
  api<ApiAdminSubcategory>(`/admin/subcategories/${encodeURIComponent(slug)}`, { method: 'PATCH', body }).then(toSubCategory);
export const deleteSubCategory = (slug: string) => api<void>(`/admin/subcategories/${encodeURIComponent(slug)}`, { method: 'DELETE' });

/** Photos the API takes: JPG, PNG or WebP, up to 2 MB. Checked here first, so a wrong file fails at once. */
export function photoProblem(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Use a JPG, PNG or WebP photo.';
  if (file.size > 2 * 1024 * 1024) return 'This photo is too big. Use one under 2 MB.';
  return '';
}

/** Sends one photo to the API and gives back its address. JPG, PNG or WebP, up to 2 MB. */
export function uploadPhoto(folder: 'products' | 'categories', file: File) {
  const form = new FormData();
  form.append('photo', file);
  return api<{ url: string }>(`/admin/uploads/${folder}`, { method: 'POST', body: form }).then((r) => r.url);
}
