import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { repeat } from '../common/jobs.js';
import { AlertsService } from './alerts.service.js';
import { AutoPauseService } from './auto-pause.service.js';

const EVERY_MS = 60_000;

/** Looks once a minute. One look never starts before the last one ended. */
@Injectable()
export class AlertsTimer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Alerts');
  private stop?: () => void;
  private busy = false;

  constructor(
    private readonly alerts: AlertsService,
    private readonly autoPause: AutoPauseService,
  ) {}

  onModuleInit() {
    this.stop = repeat(EVERY_MS, () => this.look());
  }

  onModuleDestroy() {
    this.stop?.();
  }

  private async look() {
    if (this.busy) return;
    this.busy = true;
    // Each job on its own: one that fails doesn't stop the other
    for (const [name, job] of [['Auto-pause', () => this.autoPause.run()], ['Alert emails', () => this.alerts.run()]] as const) {
      try { await job(); } catch (error) { this.logger.warn(`${name} failed: ${(error as Error).message}`); }
    }
    this.busy = false;
  }
}
