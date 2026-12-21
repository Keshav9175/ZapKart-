import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminOffersController, CouponsController, MyCouponsController } from './coupons.controller.js';
import { CouponsService } from './coupons.service.js';

@Module({
  imports: [AuthModule], // CustomerAuthGuard
  controllers: [MyCouponsController, CouponsController, AdminOffersController],
  providers: [CouponsService],
  exports: [CouponsService], // checkout checks and takes coupons
})
export class CouponsModule {}
