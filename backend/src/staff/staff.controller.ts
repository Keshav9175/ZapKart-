import { Body, Controller, Delete, Get, HttpCode, Post, Query, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk, ApiPathParam, ApiQueryFrom } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import {
  invitedSchema, inviteStaffSchema, listStaffQuery, staffListSchema, staffViewSchema, updateStaffSchema,
  type InviteStaffBody, type ListStaffQuery, type UpdateStaffBody,
} from './staff.schemas.js';
import { StaffService } from './staff.service.js';

/** Staff management. Store staff only see and manage people of their own stores. */
@ApiTags('Admin: staff')
@AdminRoute()
@Controller('admin/staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  @Can('staff.view')
  @ApiOperation({ summary: 'List staff', description: 'Sorted by name. Store staff only see people of their stores.' })
  @ApiQueryFrom(listStaffQuery)
  @ApiOk(staffListSchema)
  list(@Query(new ZodPipe(listStaffQuery)) query: ListStaffQuery, @CurrentStaff() viewer: StaffPrincipal) {
    return this.staff.list(query, viewer);
  }

  @Get(':id')
  @Can('staff.view')
  @ApiOperation({ summary: 'One staff member' })
  @ApiPathParam('id', 'Staff id', 2)
  @ApiOk(staffViewSchema)
  @ApiErrors([404, 'NO_STAFF: unknown, or not in your stores'])
  get(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.staff.get(id, viewer);
  }

  @Post()
  @Can('staff.manage')
  @ApiOperation({
    summary: 'Invite someone',
    description: 'Creates the account as "invited" and emails a link to set a password (works 7 days). You can only give roles that can do less than (or the same as) yours, at your own stores.',
  })
  @ApiBodyFrom(inviteStaffSchema)
  @ApiOk(invitedSchema, 'Invited', 201)
  @ApiErrors(
    [400, 'INVALID_INPUT; NO_ROLE; STORES_NEEDED; NO_STORE'],
    [403, 'ROLE_TOO_HIGH; NOT_YOUR_STORE'],
    [409, 'EMAIL_TAKEN; OWNER_VIA_PARTNER: store owners are added with their business'],
  )
  invite(@Body(new ZodPipe(inviteStaffSchema)) body: InviteStaffBody, @CurrentStaff() viewer: StaffPrincipal) {
    return this.staff.invite(body, viewer);
  }

  @Patch(':id')
  @Can('staff.manage')
  @ApiOperation({
    summary: 'Change someone’s details, role, stores or access',
    description: 'status "off" ends every login of that person at once. You cannot change your own role, stores or access.',
  })
  @ApiPathParam('id', 'Staff id', 2)
  @ApiBodyFrom(updateStaffSchema)
  @ApiOk(staffViewSchema)
  @ApiErrors(
    [400, 'INVALID_INPUT; NO_ROLE; STORES_NEEDED; NO_STORE'],
    [403, 'ROLE_TOO_HIGH; NOT_YOUR_STORE'],
    [404, 'NO_STAFF'],
    [409, 'SELF_CHANGE; LAST_SUPER_ADMIN; NOT_JOINED; OWNER_VIA_PARTNER'],
  )
  update(@IdParam() id: number, @Body(new ZodPipe(updateStaffSchema)) body: UpdateStaffBody, @CurrentStaff() viewer: StaffPrincipal) {
    return this.staff.update(id, body, viewer);
  }

  @Delete(':id')
  @HttpCode(204)
  @Can('staff.manage')
  @ApiOperation({
    summary: 'Delete someone’s account',
    description: 'For good. Ends every login at once, and the email can be invited again. Past orders, tickets and the activity log keep their name. To stop someone only for a while, use PATCH with status "off".',
  })
  @ApiPathParam('id', 'Staff id', 2)
  @ApiNoContent('Deleted')
  @ApiErrors(
    [403, 'ROLE_TOO_HIGH; NOT_YOUR_STORE'],
    [404, 'NO_STAFF'],
    [409, 'SELF_CHANGE; LAST_SUPER_ADMIN; OWNER_VIA_PARTNER: store owners can only be turned off'],
  )
  remove(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.staff.remove(id, viewer);
  }

  @Post(':id/invite')
  @HttpCode(200)
  @Can('staff.manage')
  @ApiOperation({ summary: 'Send the invite again', description: 'Makes a new link. The old one stops working.' })
  @ApiPathParam('id', 'Staff id', 2)
  @ApiOk(z.object({ inviteSent: z.boolean() }))
  @ApiErrors([404, 'NO_STAFF'], [409, 'ALREADY_JOINED'])
  resendInvite(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.staff.resendInvite(id, viewer);
  }
}
