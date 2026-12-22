import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { CartModule } from '../cart/cart.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { Review, ReviewSchema } from '../reviews/review.schema.js';
import { TicketThread, TicketThreadSchema } from '../support/ticket-thread.schema.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';

@Module({
  imports: [
    AuthModule, CustomersModule, CartModule, UploadsModule,
    // Deleting an account also cleans the shopper out of these
    MongooseModule.forFeature([{ name: TicketThread.name, schema: TicketThreadSchema }, { name: Review.name, schema: ReviewSchema }]),
  ],
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
