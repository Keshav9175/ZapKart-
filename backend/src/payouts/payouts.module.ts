import { Module } from '@nestjs/common';
import { AdminPayoutsController } from './payouts.controller.js';
import { PayoutsService } from './payouts.service.js';

/** Settings (commission) and the activity log are global modules, so nothing else to import. */
@Module({
  controllers: [AdminPayoutsController],
  providers: [PayoutsService],
})
export class PayoutsModule {}
