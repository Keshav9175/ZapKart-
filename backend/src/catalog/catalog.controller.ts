import { Controller, Get, Param } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';

/**
 * The shop's products. Public: no login needed to look at products.
 *   GET catalog                → all categories and live products, with packs and prices
 *   GET products/:slug/content → the "About this product" text of one product
 */
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('catalog')
  getCatalog() {
    return this.catalog.getCatalog();
  }

  @Get('products/:slug/content')
  getContent(@Param('slug') slug: string) {
    return this.catalog.getContent(slug);
  }
}
