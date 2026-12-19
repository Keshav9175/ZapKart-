import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { z } from 'zod';
import { toOpenApi } from '../common/openapi.js';
import { HealthService } from './health.service.js';

const reportSchema = z.object({
  status: z.enum(['ok', 'error']),
  mysql: z.enum(['up', 'down']),
  mongo: z.enum(['up', 'down']),
});

@ApiTags('Health')
@SkipThrottle() // servers that watch the API ask often; never block them
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Are both databases reachable?' })
  @ApiResponse({ status: 200, description: 'Both up', schema: toOpenApi(reportSchema) })
  @ApiResponse({ status: 503, description: 'One is down (same shape, status "error")', schema: toOpenApi(reportSchema) })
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
