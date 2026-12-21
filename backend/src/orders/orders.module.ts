import { Module } from '@nestjs/common';
import { AddressesModule } from '../addresses/addresses.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AdminOrdersController, OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { RazorpayService } from './razorpay.service.js';

@Module({
  imports: [AuthModule, AddressesModule, SettingsModule, CouponsModule],
  controllers: [OrdersController, AdminOrdersController],
  providers: [OrdersService, RazorpayService],
})
export class OrdersModule {}
