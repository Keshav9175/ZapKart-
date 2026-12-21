import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { RefundsService } from './refunds.service.js';
import { AdminRefundsController, AdminTicketsController, MyTicketsController, MyUploadsController } from './support.controller.js';
import { TicketThread, TicketThreadSchema } from './ticket-thread.schema.js';
import { TicketsService } from './tickets.service.js';

/** Phase 7: support tickets (MySQL + MongoDB threads), refunds and replacements. */
@Module({
  imports: [AuthModule, OrdersModule, SettingsModule, UploadsModule, MongooseModule.forFeature([{ name: TicketThread.name, schema: TicketThreadSchema }])],
  controllers: [MyTicketsController, MyUploadsController, AdminTicketsController, AdminRefundsController],
  providers: [TicketsService, RefundsService],
})
export class SupportModule {}
