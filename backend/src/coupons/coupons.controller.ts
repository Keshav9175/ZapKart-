import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiNoContent, ApiOk, ApiPathParam } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import {
  adminOfferListSchema, adminOfferSchema, couponCode, couponListSchema, couponSchema, myCouponsSchema, offerInputSchema, offerUpdateSchema, offerUseListSchema,
  type OfferInput,
} from './coupons.schemas.js';
import { CouponsService } from './coupons.service.js';

/** Coupons for the website's cart. No login needed: anyone may see the codes the cart shows. */
@ApiTags('Website: coupons')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  @ApiOperation({ summary: 'Coupons for the cart list', description: 'Not hidden, not paused, not over. Ones that start later come too (the cart shows them from their start). Money in paise.' })
  @ApiOk(couponListSchema)
  async list() {
    return { coupons: await this.coupons.publicList() };
  }

  @Get(':code')
  @ApiOperation({ summary: 'One code a shopper typed', description: 'Hidden codes too. A paused or ended code still comes back: the cart says why it doesn’t work. Whether it works on an order is checked again when the order is placed.' })
  @ApiPathParam('code', 'The coupon code', 'FRESH10')
  @ApiOk(couponSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_COUPON'])
  byCode(@Param('code', new ZodPipe(couponCode)) code: string) {
    return this.coupons.byCode(code);
  }
}

/** What the logged-in shopper may use: are they new, and how often did they use each code. */
@ApiTags('Shopper: coupons')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me/coupons')
export class MyCouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  @ApiOperation({ summary: 'My coupon uses', description: 'newShopper decides who gets "new shoppers only" codes. Cancelled orders don’t count.' })
  @ApiOk(myCouponsSchema)
  @ApiErrors([401, 'NO_TOKEN; BAD_TOKEN'])
  mine(@CustomerId() customerId: number) {
    return this.coupons.mine(customerId);
  }
}

/** The admin's Offers pages. */
@ApiTags('Admin: offers')
@AdminRoute()
@Controller('admin/offers')
export class AdminOffersController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  @Can('offers.view')
  @ApiOperation({ summary: 'Every offer', description: 'Newest first, with how many orders used each one, the discount given and what those orders came to (cancelled orders left out).' })
  @ApiOk(adminOfferListSchema)
  async list() {
    return { offers: await this.coupons.adminList() };
  }

  @Get(':id')
  @Can('offers.view')
  @ApiPathParam('id', 'Offer id', 1)
  @ApiOk(adminOfferSchema)
  @ApiErrors([404, 'NO_OFFER'])
  get(@IdParam() id: number) {
    return this.coupons.adminGet(id);
  }

  @Get(':id/uses')
  @Can('offers.view')
  @ApiOperation({ summary: 'Orders that used an offer', description: 'Newest first, up to 500. Cancelled orders gave their use back, so they don’t show.' })
  @ApiPathParam('id', 'Offer id', 1)
  @ApiOk(offerUseListSchema)
  @ApiErrors([404, 'NO_OFFER'])
  async uses(@IdParam() id: number) {
    return { uses: await this.coupons.uses(id) };
  }

  @Post()
  @Can('offers.edit')
  @ApiOperation({ summary: 'Add an offer', description: 'Money in paise. kind "amount" needs amount (and minOrder at least that much), "percent" needs percent and upTo. It starts from now on and ends after it starts.' })
  @ApiBodyFrom(offerInputSchema)
  @ApiOk(adminOfferSchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT'], [409, 'CODE_TAKEN'])
  create(@Body(new ZodPipe(offerInputSchema)) body: OfferInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.coupons.create(body, viewer);
  }

  @Put(':id')
  @Can('offers.edit')
  @ApiOperation({ summary: 'Change an offer', description: 'Send every field, like the form does. Once an order used it, only the end, the limits, "new shoppers only" and "hidden" may change (409 OFFER_USED otherwise).' })
  @ApiPathParam('id', 'Offer id', 1)
  @ApiBodyFrom(offerUpdateSchema)
  @ApiOk(adminOfferSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_OFFER'], [409, 'CODE_TAKEN; OFFER_USED; OFFER_ENDED'])
  update(@IdParam() id: number, @Body(new ZodPipe(offerUpdateSchema)) body: OfferInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.coupons.update(id, body, viewer);
  }

  @Post(':id/pause')
  @Can('offers.edit')
  @HttpCode(200)
  @ApiOperation({ summary: 'Pause an offer', description: 'Shoppers can’t use it until it is resumed. Orders already placed keep their discount.' })
  @ApiPathParam('id', 'Offer id', 1)
  @ApiOk(adminOfferSchema)
  @ApiErrors([404, 'NO_OFFER'], [409, 'OFFER_ENDED'])
  pause(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.coupons.setPaused(id, true, viewer);
  }

  @Post(':id/resume')
  @Can('offers.edit')
  @HttpCode(200)
  @ApiPathParam('id', 'Offer id', 1)
  @ApiOk(adminOfferSchema)
  @ApiErrors([404, 'NO_OFFER'], [409, 'OFFER_ENDED'])
  resume(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.coupons.setPaused(id, false, viewer);
  }

  @Post(':id/end')
  @Can('offers.edit')
  @HttpCode(200)
  @ApiOperation({ summary: 'End an offer now', description: 'It can’t start again. Copy it to run it again.' })
  @ApiPathParam('id', 'Offer id', 1)
  @ApiOk(adminOfferSchema)
  @ApiErrors([404, 'NO_OFFER'])
  end(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.coupons.end(id, viewer);
  }

  @Delete(':id')
  @Can('offers.edit')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an offer', description: 'Only one no order ever used. A used offer is ended instead.' })
  @ApiPathParam('id', 'Offer id', 1)
  @ApiNoContent()
  @ApiErrors([404, 'NO_OFFER'], [409, 'OFFER_USED'])
  remove(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.coupons.remove(id, viewer);
  }
}
