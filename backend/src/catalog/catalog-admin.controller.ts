import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk, ApiPathParam } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import {
  adminCatalogSchema, adminCategorySchema, adminProductSchema, adminSubcategorySchema, categoryInputSchema, categoryOrderSchema,
  categoryUpdateSchema, productInputSchema, productStatusSchema, subcategoryInputSchema, subcategoryUpdateSchema,
  type CategoryInput, type CategoryOrder, type CategoryUpdate, type ProductInput, type ProductStatusBody, type SubcategoryInput, type SubcategoryUpdate,
} from './catalog-admin.schemas.js';
import { CatalogAdminService } from './catalog-admin.service.js';

/** A slug from the URL, like :slug in /admin/products/:slug. Anything else → 400 INVALID_INPUT. */
const SlugParam = () => Param('slug', new ZodPipe(z.string().regex(/^[a-z0-9-]{1,120}$/, 'Not a valid slug')));

/**
 * Editing the catalogue (Phase 4). Prices in paise, like everywhere in the API.
 * The website only sees live products in active categories (GET /catalog); changes show there on its next load.
 */
@ApiTags('Admin: catalogue')
@AdminRoute()
@Controller('admin')
export class CatalogAdminController {
  constructor(private readonly catalog: CatalogAdminService) {}

  @Get('catalog')
  @Can('products.view')
  @ApiOperation({ summary: 'The whole catalogue, for the admin', description: 'All categories (hidden ones too), sub-categories with their categories, and every product: live, drafts and archived, with sizes, prices and text.' })
  @ApiOk(adminCatalogSchema)
  getCatalog() {
    return this.catalog.getCatalog();
  }

  /* ---------- products ---------- */

  @Get('products/:slug')
  @Can('products.view')
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiOk(adminProductSchema)
  @ApiErrors([404, 'NO_PRODUCT'])
  getProduct(@SlugParam() slug: string) {
    return this.catalog.getProduct(slug);
  }

  @Post('products')
  @Can('products.edit')
  @ApiOperation({
    summary: 'Add a product',
    description: 'With its sizes and prices (paise). status "live" puts it on sale at once and needs a sub-category. Every store gets an empty shelf (stock 0) for each size. The slug is made from the name.',
  })
  @ApiBodyFrom(productInputSchema)
  @ApiOk(adminProductSchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT; NO_CATEGORY'], [409, 'NAME_TAKEN'])
  createProduct(@Body(new ZodPipe(productInputSchema)) body: ProductInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.createProduct(body, viewer);
  }

  @Put('products/:slug')
  @Can('products.edit')
  @ApiOperation({
    summary: 'Save a product',
    description: 'The whole form, every time. Sizes: send `id` to change one that exists; leave `id` out to add one. Sizes left out stop being sold (they stay in past orders). '
      + 'The slug never changes, even when the name does. Saving an archived product brings it back, which needs products.archive.',
  })
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiBodyFrom(productInputSchema)
  @ApiOk(adminProductSchema)
  @ApiErrors([400, 'INVALID_INPUT; NO_CATEGORY'], [403, 'NOT_ALLOWED'], [404, 'NO_PRODUCT'], [409, 'NAME_TAKEN'])
  updateProduct(@SlugParam() slug: string, @Body(new ZodPipe(productInputSchema)) body: ProductInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.updateProduct(slug, body, viewer);
  }

  @Patch('products/status')
  @Can('products.archive')
  @ApiOperation({ summary: 'Archive, bring back or put on sale', description: 'One product or many at once. Archived products disappear from every store; their stock counts stay. "live" needs each product to have a sub-category and a size.' })
  @ApiBodyFrom(productStatusSchema)
  @ApiOk(z.array(adminProductSchema), 'The products, as they are now')
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PRODUCT'], [409, 'NOT_READY'])
  setProductStatus(@Body(new ZodPipe(productStatusSchema)) body: ProductStatusBody, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.setProductStatus(body, viewer);
  }

  /* ---------- categories ---------- */

  @Post('categories')
  @Can('categories.edit')
  @ApiOperation({ summary: 'Add a category', description: 'It goes last on the website. The slug is made from the name.' })
  @ApiBodyFrom(categoryInputSchema)
  @ApiOk(adminCategorySchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT'], [409, 'NAME_TAKEN'])
  createCategory(@Body(new ZodPipe(categoryInputSchema)) body: CategoryInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.createCategory(body, viewer);
  }

  // Declared before categories/:slug, so "order" is not read as a slug
  @Put('categories/order')
  @Can('categories.edit')
  @ApiOperation({ summary: 'Change the order of the categories', description: 'Send every category slug once, in the order the website should show them.' })
  @ApiBodyFrom(categoryOrderSchema)
  @ApiOk(z.array(adminCategorySchema))
  @ApiErrors([400, 'INVALID_INPUT'])
  orderCategories(@Body(new ZodPipe(categoryOrderSchema)) body: CategoryOrder, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.orderCategories(body, viewer);
  }

  @Patch('categories/:slug')
  @Can('categories.edit')
  @ApiOperation({ summary: 'Change a category', description: 'Send only what changes. The slug stays the same. active: false hides it, and its products, from the website.' })
  @ApiPathParam('slug', 'Category slug', 'dairy')
  @ApiBodyFrom(categoryUpdateSchema)
  @ApiOk(adminCategorySchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_CATEGORY'], [409, 'NAME_TAKEN'])
  updateCategory(@SlugParam() slug: string, @Body(new ZodPipe(categoryUpdateSchema)) body: CategoryUpdate, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.updateCategory(slug, body, viewer);
  }

  @Delete('categories/:slug')
  @HttpCode(204)
  @Can('categories.edit')
  @ApiOperation({ summary: 'Delete an empty category', description: 'Only when no sub-category is linked to it and no product (archived ones too) is in it.' })
  @ApiPathParam('slug', 'Category slug', 'frozen-food')
  @ApiNoContent('Deleted')
  @ApiErrors([404, 'NO_CATEGORY'], [409, 'IN_USE'])
  deleteCategory(@SlugParam() slug: string, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.deleteCategory(slug, viewer);
  }

  /* ---------- sub-categories ---------- */

  @Post('subcategories')
  @Can('categories.edit')
  @ApiOperation({ summary: 'Add a sub-category', description: 'A shelf inside one or more categories, like Milk in Dairy & eggs.' })
  @ApiBodyFrom(subcategoryInputSchema)
  @ApiOk(adminSubcategorySchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT; NO_CATEGORY'], [409, 'NAME_TAKEN'])
  createSubcategory(@Body(new ZodPipe(subcategoryInputSchema)) body: SubcategoryInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.createSubcategory(body, viewer);
  }

  @Patch('subcategories/:slug')
  @Can('categories.edit')
  @ApiOperation({ summary: 'Change a sub-category', description: 'Send only what changes. `categories` is the full new list. A category can’t be taken away while products in it use this sub-category.' })
  @ApiPathParam('slug', 'Sub-category slug', 'milk')
  @ApiBodyFrom(subcategoryUpdateSchema)
  @ApiOk(adminSubcategorySchema)
  @ApiErrors([400, 'INVALID_INPUT; NO_CATEGORY'], [404, 'NO_SUBCATEGORY'], [409, 'NAME_TAKEN; IN_USE'])
  updateSubcategory(@SlugParam() slug: string, @Body(new ZodPipe(subcategoryUpdateSchema)) body: SubcategoryUpdate, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.updateSubcategory(slug, body, viewer);
  }

  @Delete('subcategories/:slug')
  @HttpCode(204)
  @Can('categories.edit')
  @ApiOperation({ summary: 'Delete an unused sub-category', description: 'Only when no product (archived ones too) uses it.' })
  @ApiPathParam('slug', 'Sub-category slug', 'ice-cream')
  @ApiNoContent('Deleted')
  @ApiErrors([404, 'NO_SUBCATEGORY'], [409, 'IN_USE'])
  deleteSubcategory(@SlugParam() slug: string, @CurrentStaff() viewer: StaffPrincipal) {
    return this.catalog.deleteSubcategory(slug, viewer);
  }
}
