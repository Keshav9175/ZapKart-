import { Body, Controller, Delete, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk, ApiPathParam } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { addressInputSchema, addressListSchema, addressSchema, type AddressInput } from './addresses.schemas.js';
import { AddressesService } from './addresses.service.js';

/** The logged-in shopper's saved addresses. Every route needs the shopper's access token. */
@ApiTags('Shopper: addresses')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me/addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'My saved addresses', description: 'The default one first.' })
  @ApiOk(addressListSchema)
  @ApiErrors([401, 'NO_TOKEN; BAD_TOKEN'])
  async list(@CustomerId() customerId: number) {
    return { addresses: await this.addresses.list(customerId) };
  }

  @Post()
  @ApiOperation({ summary: 'Save a new address', description: 'The first address becomes the default. Up to 20.' })
  @ApiBodyFrom(addressInputSchema)
  @ApiOk(addressSchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT; TOO_MANY'], [401, 'NO_TOKEN'])
  create(@CustomerId() customerId: number, @Body(new ZodPipe(addressInputSchema)) body: AddressInput) {
    return this.addresses.create(customerId, body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Change an address', description: 'Send every field, like the form does. Orders placed before keep the old address.' })
  @ApiPathParam('id', 'Address id', 12)
  @ApiBodyFrom(addressInputSchema)
  @ApiOk(addressSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [401, 'NO_TOKEN'], [404, 'NO_ADDRESS'])
  update(@CustomerId() customerId: number, @IdParam() id: number, @Body(new ZodPipe(addressInputSchema)) body: AddressInput) {
    return this.addresses.update(customerId, id, body);
  }

  @Put(':id/default')
  @HttpCode(204)
  @ApiOperation({ summary: 'Make it my usual address' })
  @ApiPathParam('id', 'Address id', 12)
  @ApiNoContent()
  @ApiErrors([401, 'NO_TOKEN'], [404, 'NO_ADDRESS'])
  setDefault(@CustomerId() customerId: number, @IdParam() id: number) {
    return this.addresses.setDefault(customerId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an address', description: 'If it was the default, the oldest other address becomes the default.' })
  @ApiPathParam('id', 'Address id', 12)
  @ApiNoContent()
  @ApiErrors([401, 'NO_TOKEN'], [404, 'NO_ADDRESS'])
  remove(@CustomerId() customerId: number, @IdParam() id: number) {
    return this.addresses.remove(customerId, id);
  }
}
