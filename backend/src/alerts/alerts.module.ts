import { Module } from '@nestjs/common';
import { ReportsModule } from '../reports/reports.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AlertsService } from './alerts.service.js';
import { AutoPauseService } from './auto-pause.service.js';
import { AlertsTimer } from './alerts.timer.js';

/** What ZapKart does by itself: alert emails, the 7 am summary, and pausing stores that fall behind. */
@Module({
  imports: [ReportsModule, SettingsModule],
  providers: [AlertsService, AutoPauseService, AlertsTimer],
})
export class AlertsModule {}
