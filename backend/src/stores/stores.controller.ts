import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam, ApiQueryFrom } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { StockService } from './stock.service.js';
import { StoresService } from './stores.service.js';
import {
  partnerInputSchema, partnerUpdateSchema, partnerViewSchema, publicStockSchema, publicStoreSchema, stockBulkSchema, stockChangeSchema, stockHideSchema, stockListQuery, stockRowSchema,
  storeInputSchema, storeStatusSchema, storeUpdateSchema, storeViewSchema,
  type PartnerInput, type PartnerUpdate, type StockBulk, type StockChange, type StockHide, type StoreInput, type StoreStatusBody, type StoreUpdate,
} from './stores.schemas.js';

const inviteResult = z.object({ inviteSent: z.boolean().meta({ description: 'false when the email could not be sent (the login itself is made).' }) });

@ApiTags('Admin: stores and owners')
@AdminRoute()
@Controller('admin')
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  /* ---------- businesses (partners) ---------- */

  @Get('partners')
  @Can('partners.view')
  @ApiOperation({ summary: 'Businesses that own stores', description: 'People who work at some stores only see the businesses behind those stores. Bank accounts show only their last 4 digits.' })
  @ApiOk(z.array(partnerViewSchema))
  listPartners(@CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.listPartners(viewer);
  }

  @Post('partners')
  @Can('partners.manage')
  @ApiOperation({ summary: 'Add a business', description: 'Also makes the owner’s admin login (role Store owner) and emails them a link to set a password. The bank account number is locked (AES-256-GCM) before it is saved.' })
  @ApiBodyFrom(partnerInputSchema)
  @ApiOk(z.object({ partner: partnerViewSchema }).extend(inviteResult.shape), 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT'], [409, 'NAME_TAKEN; EMAIL_TAKEN'])
  createPartner(@Body(new ZodPipe(partnerInputSchema)) body: PartnerInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.createPartner(body, viewer);
  }

  @Patch('partners/:id')
  @Can('partners.manage')
  @ApiOperation({ summary: 'Change a business', description: 'Send only what changes. Name, email and phone of the owner’s login change with it. Leave bankAccount out to keep the saved one.' })
  @ApiPathParam('id', 'Business id', 1)
  @ApiBodyFrom(partnerUpdateSchema)
  @ApiOk(partnerViewSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PARTNER'], [409, 'NAME_TAKEN; EMAIL_TAKEN'])
  updatePartner(@IdParam() id: number, @Body(new ZodPipe(partnerUpdateSchema)) body: PartnerUpdate, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.updatePartner(id, body, viewer);
  }

  @Post('partners/:id/login')
  @HttpCode(200)
  @Can('partners.manage')
  @ApiOperation({ summary: 'Email the owner a new login link', description: 'Only while they haven’t set a password. The old link stops working.' })
  @ApiPathParam('id', 'Business id', 4)
  @ApiOk(inviteResult)
  @ApiErrors([404, 'NO_PARTNER'], [409, 'ALREADY_JOINED; ACCESS_OFF; EMAIL_TAKEN'])
  sendOwnerLogin(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.sendOwnerLogin(id, viewer);
  }

  /* ---------- stores ---------- */

  @Get('stores')
  @ApiOperation({ summary: 'The stores you can see', description: 'Any logged-in staff member: the store picker and order pages need the names. Store roles only get their own stores.' })
  @ApiOk(z.array(storeViewSchema))
  listStores(@CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.listStores(viewer);
  }

  @Get('stores/:id')
  @Can('stores.view')
  @ApiPathParam('id', 'Store id', 1)
  @ApiOk(storeViewSchema)
  @ApiErrors([404, 'NO_STORE'])
  getStore(@IdParam() id: number, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.getStore(id, viewer);
  }

  @Post('stores')
  @Can('stores.create')
  @ApiOperation({ summary: 'Add a store', description: 'It starts as "setup" (shoppers can’t see it), with stock 0 for every pack. The business owner sees it in their login.' })
  @ApiBodyFrom(storeInputSchema)
  @ApiOk(storeViewSchema, 'Created', 201)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PARTNER'], [409, 'NAME_TAKEN; PINCODE_TAKEN'])
  createStore(@Body(new ZodPipe(storeInputSchema)) body: StoreInput, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.createStore(body, viewer);
  }

  @Patch('stores/:id')
  @Can('stores.edit')
  @ApiOperation({ summary: 'Change a store’s details', description: 'Send only what changes. pincodes replaces the whole list.' })
  @ApiPathParam('id', 'Store id', 1)
  @ApiBodyFrom(storeUpdateSchema)
  @ApiOk(storeViewSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_STORE'], [409, 'NAME_TAKEN; PINCODE_TAKEN'])
  updateStore(@IdParam() id: number, @Body(new ZodPipe(storeUpdateSchema)) body: StoreUpdate, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.updateStore(id, body, viewer);
  }

  @Post('stores/:id/status')
  @HttpCode(200)
  @Can('stores.view')
  @ApiOperation({ summary: 'Make active or inactive, archive, or bring back', description: 'open and pause need stores.open (the first opening also stores.edit). archive and restore need stores.create.' })
  @ApiPathParam('id', 'Store id', 3)
  @ApiBodyFrom(storeStatusSchema)
  @ApiOk(storeViewSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [403, 'NOT_ALLOWED'], [404, 'NO_STORE'], [409, 'WRONG_STATUS; PINCODE_TAKEN (restore)'])
  setStatus(@IdParam() id: number, @Body(new ZodPipe(storeStatusSchema)) body: StoreStatusBody, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stores.setStatus(id, body, viewer);
  }
}

@ApiTags('Admin: stock')
@AdminRoute()
@Controller('admin/stock')
export class StockController {
  constructor(private readonly stock: StockService) {}

  @Get()
  @Can('inventory.view')
  @ApiOperation({ summary: 'Stock per store per pack', description: 'One row per pack per store you can see.' })
  @ApiQueryFrom(stockListQuery)
  @ApiOk(z.array(stockRowSchema))
  @ApiErrors([404, 'NO_STORE'])
  list(@Query(new ZodPipe(stockListQuery)) query: z.infer<typeof stockListQuery>, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stock.list(viewer, query.storeId);
  }

  @Patch(':storeId/:packId')
  @Can('inventory.adjust')
  @ApiOperation({ summary: 'Receive, remove or count stock, or set the alert level', description: 'Each change is written to the activity log. remove never goes below 0.' })
  @ApiPathParam('storeId', 'Store id', 1)
  @ApiPathParam('packId', 'Pack id', 12)
  @ApiBodyFrom(stockChangeSchema)
  @ApiOk(stockRowSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_STORE; NO_PACK'], [409, 'NOT_ENOUGH: removing more than is on the shelf'])
  change(@IdParam('storeId') storeId: number, @IdParam('packId') packId: number, @Body(new ZodPipe(stockChangeSchema)) body: StockChange, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stock.change(storeId, packId, body, viewer);
  }

  @Post('bulk')
  @HttpCode(200)
  @Can('inventory.adjust')
  @ApiOperation({ summary: 'Receive, remove or count stock of many items at once', description: 'All of them are saved, or none: if one item can’t be changed, nothing is. The activity log gets one line per store.' })
  @ApiBodyFrom(stockBulkSchema)
  @ApiOk(z.array(stockRowSchema))
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_STORE; NO_PACK'], [409, 'NOT_ENOUGH: removing more than is on the shelf'])
  changeMany(@Body(new ZodPipe(stockBulkSchema)) body: StockBulk, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stock.changeMany(body, viewer);
  }

  @Post('hide')
  @HttpCode(200)
  @Can('inventory.hide')
  @ApiOperation({ summary: 'Hide packs from shoppers at one store, or show them again', description: 'The counts stay as they are.' })
  @ApiBodyFrom(stockHideSchema)
  @ApiOk(z.object({ changed: z.number() }))
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_STORE'])
  hide(@Body(new ZodPipe(stockHideSchema)) body: StockHide, @CurrentStaff() viewer: StaffPrincipal) {
    return this.stock.hide(body, viewer);
  }
}

@ApiTags('Stores')
@Controller('stores')
export class PublicStoresController {
  constructor(private readonly stock: StockService) {}

  @Get()
  @ApiOperation({ summary: 'Stores shoppers can order from', description: 'For the website’s location picker: which store serves a PIN code, whether it is open now, and which products it has run out of.' })
  @ApiOk(z.array(publicStoreSchema))
  list() {
    return this.stock.publicStores();
  }

  @Get(':slug/stock')
  @ApiOperation({ summary: 'Units of every pack at one store', description: 'For "Only 3 left" and "Sold out". Hidden packs count as 0.' })
  @ApiPathParam('slug', 'Store slug', 'indiranagar')
  @ApiOk(publicStockSchema)
  @ApiErrors([404, 'NO_STORE'])
  stockOf(@Param('slug') slug: string) {
    return this.stock.publicStock(slug);
  }
}
