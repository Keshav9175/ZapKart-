import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { CartController } from './cart.controller.js';
import { Cart, CartSchema } from './cart.schema.js';
import { CartService } from './cart.service.js';

@Module({
  imports: [AuthModule, MongooseModule.forFeature([{ name: Cart.name, schema: CartSchema }])],
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService], // orders take out what was bought, a deleted account takes its cart along
})
export class CartModule {}
