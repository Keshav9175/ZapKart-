import { Module } from '@nestjs/common';
import { AdminReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  controllers: [AdminReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
