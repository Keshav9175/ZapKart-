import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogAdminController } from './catalog-admin.controller.js';
import { CatalogAdminService } from './catalog-admin.service.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { ProductContent, ProductContentSchema } from './product-content.schema.js';

@Module({
  // Lets CatalogService ask for the product_content collection with @InjectModel.
  imports: [MongooseModule.forFeature([{ name: ProductContent.name, schema: ProductContentSchema }])],
  controllers: [CatalogController, CatalogAdminController],
  providers: [CatalogService, CatalogAdminService],
})
export class CatalogModule {}
