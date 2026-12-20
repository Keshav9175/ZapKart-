import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk, ApiPathParam } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { RolesService } from './roles.service.js';
import { permissionListSchema, roleInputSchema, roleUpdateSchema, roleViewSchema, type RoleInput, type RoleUpdate } from './staff.schemas.js';

@ApiTags('Admin: roles')
@AdminRoute()
@Controller('admin')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get('permissions')
  @ApiOperation({ summary: 'Every permission, and the one each needs', description: 'For the role editor. Any logged-in staff member can read it.' })
  @ApiOk(permissionListSchema)
  permissions() {
    return this.roles.permissionList();
  }

  @Get('roles')
  @Can('staff.view')
  @ApiOperation({ summary: 'All roles with their permissions', description: 'staffCount counts people whose access is not off.' })
  @ApiOk(z.array(roleViewSchema))
  list() {
    return this.roles.list();
  }

  @Post('roles')
  @Can('roles.manage')
  @ApiOperation({ summary: 'Create a role', description: 'Permissions that the chosen ones need are added by themselves. You can only add permissions you have.' })
  @ApiBodyFrom(roleInputSchema)
  @ApiOk(roleViewSchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT'], [403, 'ROLE_TOO_HIGH'])
  create(@Body(new ZodPipe(roleInputSchema)) body: RoleInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.roles.create(body, viewer);
  }

  @Patch('roles/:id')
  @Can('roles.manage')
  @ApiOperation({ summary: 'Change a role', description: 'Changes apply to everyone with the role on their next request.' })
  @ApiPathParam('id', 'Role id', 4)
  @ApiBodyFrom(roleUpdateSchema)
  @ApiOk(roleViewSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [403, 'ROLE_LOCKED; ROLE_TOO_HIGH'], [404, 'NO_ROLE'], [409, 'ROLE_IN_USE: scope change while people use it'])
  update(@IdParam() id: number, @Body(new ZodPipe(roleUpdateSchema)) body: RoleUpdate, @CurrentStaff() viewer: StaffPrincipal) {
    return this.roles.update(id, body, viewer);
  }

  @Delete('roles/:id')
  @HttpCode(204)
  @Can('roles.manage')
  @ApiOperation({ summary: 'Delete a role you made', description: 'Only when nobody has it, not even people whose access is off.' })
  @ApiPathParam('id', 'Role id', 9)
  @ApiNoContent('Deleted')
  @ApiErrors([404, 'NO_ROLE'], [409, 'BUILT_IN; ROLE_IN_USE'])
  remove(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.roles.remove(id, viewer);
  }
}
