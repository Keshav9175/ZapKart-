import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { adminCustomerListSchema, adminCustomerSchema, blockSchema, type BlockInput } from './customers-admin.schemas.js';
import { CustomersAdminService } from './customers-admin.service.js';

/** The admin's Shoppers page. */
@ApiTags('Admin: shoppers')
@AdminRoute()
@Controller('admin/customers')
export class CustomersAdminController {
  constructor(private readonly customers: CustomersAdminService) {}

  @Get()
  @Can('customers.view')
  @ApiOperation({ summary: 'Shoppers', description: 'Newest first, up to 1000, with how much they ordered. Phone, email and address only with customers.contact. Store staff see people who ordered from their stores.' })
  @ApiOk(adminCustomerListSchema)
  async list(@CurrentStaff() viewer: StaffPrincipal) {
    return { customers: await this.customers.list(viewer) };
  }

  @Patch(':id')
  @Can('customers.block')
  @ApiOperation({ summary: 'Block or unblock a shopper', description: 'A blocked shopper can log in, but can’t place orders or write reviews. Orders already placed go on.' })
  @ApiPathParam('id', 'Shopper id', 1)
  @ApiBodyFrom(blockSchema)
  @ApiOk(adminCustomerSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_CUSTOMER'])
  block(@IdParam() id: number, @Body(new ZodPipe(blockSchema)) body: BlockInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.customers.setBlocked(viewer, id, body.blocked);
  }
}
