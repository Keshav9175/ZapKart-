import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiOk, ApiQueryFrom } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { activityAreas } from './activity.schema.js';
import { ActivityService } from './activity.service.js';

const listQuery = z.object({
  area: z.enum(activityAreas).optional(),
  storeId: z.coerce.number().int().positive().optional(),
  targetType: z.string().max(30).optional().describe('With targetId: the history of one thing, like an order'),
  targetId: z.coerce.number().int().positive().optional(),
  before: z.iso.datetime().optional().describe('For "load more": the nextBefore of the previous page'),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const activityList = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      byId: z.number().nullable(),
      byName: z.string().meta({ example: 'Aarav Mehta' }),
      text: z.string().meta({ example: 'Invited Priya Nair as Store manager' }),
      area: z.enum(activityAreas),
      storeId: z.number().nullable(),
      target: z.object({ type: z.string(), id: z.number() }).nullable(),
      at: z.string().meta({ example: '2026-12-20T10:15:00.000Z' }),
    }),
  ),
  nextBefore: z.string().nullable().meta({ description: 'Pass as "before" to get the next page. null = no more.' }),
});

@ApiTags('Admin: activity log')
@AdminRoute()
@Controller('admin/activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  @Can('activity.view')
  @ApiOperation({ summary: 'Who changed what, newest first', description: 'Store staff only see entries of their own stores.' })
  @ApiQueryFrom(listQuery)
  @ApiOk(activityList)
  list(@Query(new ZodPipe(listQuery)) query: z.infer<typeof listQuery>, @CurrentStaff() staff: StaffPrincipal) {
    return this.activity.list({
      area: query.area,
      storeId: query.storeId,
      target: query.targetType && query.targetId ? { type: query.targetType, id: query.targetId } : undefined,
      before: query.before ? new Date(query.before) : undefined,
      limit: query.limit,
      onlyStores: storeLimit(staff),
    });
  }
}
