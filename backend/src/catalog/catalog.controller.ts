import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrors, ApiOk, ApiPathParam } from '../common/openapi.js';
import { catalogSchema, productContentViewSchema } from './catalog.schemas.js';
import { CatalogService } from './catalog.service.js';

/**
 * The shop's products. Public: no login needed to look at products.
 *   GET catalog                → all categories and live products, with packs and prices
 *   GET products/:slug/content → the "About this product" text of one product
 */
@ApiTags('Catalogue')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('catalog')
  @ApiOperation({
    summary: 'All categories and live products',
    description: 'What the website loads when it starts. Only active categories, live products and packs on sale. Prices in paise.',
  })
  @ApiOk(catalogSchema)
  getCatalog() {
    return this.catalog.getCatalog();
  }

  @Get('products/:slug/content')
  @ApiOperation({ summary: '"About this product" text of one product', description: 'Read from MongoDB. Empty fields when the product has no text yet.' })
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiOk(productContentViewSchema)
  @ApiErrors([404, 'NO_PRODUCT: no live product with this slug'])
  getContent(@Param('slug') slug: string) {
    return this.catalog.getContent(slug);
  }
}
