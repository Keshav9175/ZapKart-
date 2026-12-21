import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { publicSettingsSchema, settingsSchema, supportSettingsSchema, updateSettingsSchema, type SettingsUpdate } from './settings.schemas.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Settings')
@Controller('settings')
export class PublicSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Fees and order rules for the website', description: 'Money in paise. Never includes the commission.' })
  @ApiOk(publicSettingsSchema)
  get() {
    return this.settings.getPublic();
  }
}

@ApiTags('Admin: settings')
@AdminRoute()
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Can('settings.manage')
  @ApiOperation({ summary: 'All platform settings' })
  @ApiOk(settingsSchema)
  get() {
    return this.settings.get();
  }

  // Any staff member: the Refund dialog (orders.refund) and the support queue (tickets.view) both need these, and they hold nothing secret
  @Get('support')
  @ApiOperation({ summary: 'Reply targets and refund limit', description: 'For every staff member, so refund and support screens use the real rules. refundLimit in paise, reply targets in minutes.' })
  @ApiOk(supportSettingsSchema)
  async support() {
    const s = await this.settings.get();
    return { replyTargets: s.replyTargets, refundLimit: s.refundLimit };
  }

  @Patch()
  @Can('settings.manage')
  @ApiOperation({ summary: 'Change some settings', description: 'Send only the fields to change. Each change is written to the activity log.' })
  @ApiBodyFrom(updateSettingsSchema)
  @ApiOk(settingsSchema)
  @ApiErrors([400, 'INVALID_INPUT'])
  update(@Body(new ZodPipe(updateSettingsSchema)) body: SettingsUpdate, @CurrentStaff() staff: StaffPrincipal) {
    return this.settings.update(body, staff);
  }
}
