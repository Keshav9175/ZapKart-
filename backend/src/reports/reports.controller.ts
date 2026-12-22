import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiErrors, ApiOk, ApiQueryFrom } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { dailyQuerySchema, dailyReportSchema, lastWeekSchema } from './reports.schemas.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Admin: reports')
@AdminRoute()
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('daily')
  @Can('reports.view')
  @ApiOperation({ summary: 'Day totals per store', description: 'Orders, sales, cancelled orders and delivery time for each full India day, per store this person can see. Sales in paise.' })
  @ApiQueryFrom(dailyQuerySchema)
  @ApiOk(dailyReportSchema)
  @ApiErrors([400, 'INVALID_INPUT'])
  daily(@Query(new ZodPipe(dailyQuerySchema)) query: { days: number }, @CurrentStaff() viewer: StaffPrincipal) {
    return this.reports.daily(viewer, query.days);
  }

  @Get('last-week')
  @Can('orders.view')
  @ApiOperation({ summary: 'Same time last week', description: 'For Home: the same weekday last week, up to this time of day, per store. Anyone who sees orders can read it.' })
  @ApiOk(lastWeekSchema)
  lastWeek(@CurrentStaff() viewer: StaffPrincipal) {
    return this.reports.lastWeek(viewer);
  }
}
