import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam, ApiQueryFrom } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { pinAddressSchema, pincodeSchema, pinSchema, placeIdSchema, placeListSchema, placeSearchSchema, type Pin } from './places.schemas.js';
import { PlacesService } from './places.service.js';

const TEN_MINUTES = 10 * 60_000;

/** The address map. No login needed: guests choose where to deliver too. Few calls each, so one visitor can't use up the day. */
@ApiTags('Website: address map')
@Controller('places')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  @Get('search')
  @Throttle({ default: { ttl: TEN_MINUTES, limit: 8 } })
  @ApiOperation({ summary: 'Search a place in India', description: 'Up to 5 names from Google. 30 searches a day for everyone together, 8 in 10 minutes for one visitor.' })
  @ApiQueryFrom(placeSearchSchema)
  @ApiOk(placeListSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [429, 'Too many searches from one visitor'], [503, 'MAP_OFF: no key in .env; MAP_LIMIT: used up for today; MAP_UNREACHABLE'])
  search(@Query(new ZodPipe(placeSearchSchema)) { q }: { q: string }) {
    return this.places.search(q);
  }

  @Get(':id/point')
  @Throttle({ default: { ttl: TEN_MINUTES, limit: 8 } })
  @ApiOperation({ summary: 'Where a found place is', description: 'Asked for the one place the shopper picks, to move the map there.' })
  @ApiPathParam('id', 'The place id from the search', 'ChIJX9OZehsUrjsRjlnPb6fKWYI')
  @ApiOk(pinSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [429, 'Too many from one visitor'], [503, 'MAP_OFF; MAP_LIMIT; MAP_UNREACHABLE'])
  point(@Param('id', new ZodPipe(placeIdSchema)) id: string) {
    return this.places.pointOf(id);
  }

  @Get('pincode/:pincode')
  @Throttle({ default: { ttl: TEN_MINUTES, limit: 8 } })
  @ApiOperation({ summary: 'Where a PIN code is', description: 'The middle of the PIN code, to open the map there. Shares the 30 look-ups a day; an answer is remembered for a day.' })
  @ApiPathParam('pincode', 'A 6-digit Indian PIN code', '411007')
  @ApiOk(pinSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PINCODE: no such PIN code'], [429, 'Too many from one visitor'], [503, 'MAP_OFF; MAP_LIMIT; MAP_UNREACHABLE'])
  pincode(@Param('pincode', new ZodPipe(pincodeSchema)) pincode: string) {
    return this.places.pointOfPincode(pincode);
  }

  // POST, so where a shopper lives doesn't end up in web addresses and server logs
  @Post('look-up')
  @HttpCode(200)
  @Throttle({ default: { ttl: TEN_MINUTES, limit: 8 } })
  @ApiOperation({ summary: 'Street, area and PIN code under the map pin', description: 'Asked once, when the shopper confirms the pin. 30 a day for everyone together, 8 in 10 minutes for one visitor.' })
  @ApiBodyFrom(pinSchema)
  @ApiOk(pinAddressSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_ADDRESS_HERE: the sea, a forest, or outside India'], [429, 'Too many look-ups from one visitor'], [503, 'MAP_OFF; MAP_LIMIT; MAP_UNREACHABLE'])
  lookUp(@Body(new ZodPipe(pinSchema)) pin: Pin) {
    return this.places.lookUp(pin);
  }
}
