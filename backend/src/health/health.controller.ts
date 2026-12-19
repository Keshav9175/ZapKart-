import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async getHealth() {
    // Ask both databases at the same time, and wait for both answers.
    const [mysqlUp, mongoUp] = await Promise.all([
      this.healthService.isMysqlUp(),
      this.healthService.isMongoUp(),
    ]);

    const report = {
      status: mysqlUp && mongoUp ? 'ok' : 'error',
      mysql: mysqlUp ? 'up' : 'down',
      mongo: mongoUp ? 'up' : 'down',
    };

    if (report.status !== 'ok') {
      throw new ServiceUnavailableException(report); // 503
    }

    return report; // 200
  }
}
