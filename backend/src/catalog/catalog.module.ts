import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogController } from './catalog.controller.js';
import { CatalogService } from './catalog.service.js';
import { ProductContent, ProductContentSchema } from './product-content.schema.js';

@Module({
  // Lets CatalogService ask for the product_content collection with @InjectModel.
  imports: [MongooseModule.forFeature([{ name: ProductContent.name, schema: ProductContentSchema }])],
  controllers: [CatalogController],
  providers: [CatalogService],
})
export class CatalogModule {}
