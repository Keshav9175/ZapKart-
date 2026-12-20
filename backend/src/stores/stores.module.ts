import { Module } from '@nestjs/common';
import { StaffModule } from '../staff/staff.module.js';
import { StockService } from './stock.service.js';
import { PublicStoresController, StockController, StoresController } from './stores.controller.js';
import { StoresService } from './stores.service.js';

/** Businesses, stores, PIN codes and stock (Phase 3). */
@Module({
  imports: [StaffModule], // owners' logins use the staff invite email
  controllers: [StoresController, StockController, PublicStoresController],
  providers: [StoresService, StockService],
})
export class StoresModule {}
