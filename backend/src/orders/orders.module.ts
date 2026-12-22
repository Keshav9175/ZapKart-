import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AddressesModule } from '../addresses/addresses.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CartModule } from '../cart/cart.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { TicketThread, TicketThreadSchema } from '../support/ticket-thread.schema.js';
import { AdminOrdersController, OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { RazorpayService } from './razorpay.service.js';

@Module({
  // Ticket threads: a cancelled replacement order writes into its ticket's history
  imports: [AuthModule, AddressesModule, SettingsModule, CouponsModule, CartModule, MongooseModule.forFeature([{ name: TicketThread.name, schema: TicketThreadSchema }])],
  controllers: [OrdersController, AdminOrdersController],
  providers: [OrdersService, RazorpayService],
  // The support module uses them for refunds and replacements
  exports: [OrdersService, RazorpayService],
})
export class OrdersModule {}
