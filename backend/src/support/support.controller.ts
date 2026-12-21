import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam, ApiQueryFrom } from '../common/openapi.js';
import { IdParam } from '../common/params.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { adminOrderSchema, orderNumber, ticketNumber } from '../orders/orders.schemas.js';
import { MAX_PHOTO_BYTES, UploadsService } from '../uploads/uploads.service.js';
import { RefundsService } from './refunds.service.js';
import {
  adminMessageSchema, adminNewTicketSchema, adminTicketListSchema, adminTicketSchema, assignSchema, declineSchema, helperListSchema, newFixSchema, newTicketSchema, photoSchema,
  shopperMessageSchema, shopperTicketListSchema, shopperTicketSchema, ticketListQuerySchema,
  type AdminMessage, type AdminNewTicket, type NewFix, type NewTicket, type ShopperMessage, type TicketListQuery,
} from './support.schemas.js';
import { TicketsService } from './tickets.service.js';

/** :id in the URL: "TK-1001" or 1001. */
const TicketParam = () => Param('id', new ZodPipe(ticketNumber));
const OrderParam = () => Param('id', new ZodPipe(orderNumber));
interface UploadedPhoto { buffer: Buffer; size: number }

const fixAnswerSchema = z.object({
  order: adminOrderSchema,
  replacement: adminOrderSchema.nullable().meta({ description: 'The free order that brings the items, when a replacement went out.' }),
});

/* =================================================================== shopper */

/** The logged-in shopper's help requests ("Get help" on an order, and the Requests page). */
@ApiTags('Shopper: support')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me/tickets')
export class MyTicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @ApiOperation({ summary: 'My requests', description: 'Newest first, up to 50, with their messages. Private notes of the team never come here.' })
  @ApiOk(shopperTicketListSchema)
  @ApiErrors([401, 'NO_TOKEN; BAD_TOKEN'])
  async list(@CustomerId() customerId: number) {
    return { tickets: await this.tickets.listMine(customerId) };
  }

  @Get(':id')
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiOk(shopperTicketSchema)
  @ApiErrors([404, 'NO_TICKET'])
  get(@CustomerId() customerId: number, @TicketParam() id: number) {
    return this.tickets.getMine(customerId, id);
  }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({
    summary: 'Ask for help',
    description: [
      'missing, wrong and damaged need the order and the items (packId and how many, never more than the order had). late needs the order.',
      'Photos: upload each with POST /me/uploads first, then send their addresses. One open request per problem and order: a second one answers 409 TICKET_OPEN with its ticketId.',
      'Refunds are decided by the team: wants and upi only say what the shopper would like.',
    ].join('\n\n'),
  })
  @ApiBodyFrom(newTicketSchema)
  @ApiOk(shopperTicketSchema, 'Sent', 201)
  @ApiErrors([400, 'INVALID_INPUT; NO_ORDER; NOT_IN_ORDER; TOO_MANY'], [404, 'NO_ORDER'], [409, 'TICKET_OPEN; TOO_MANY_TICKETS'])
  create(@CustomerId() customerId: number, @Body(new ZodPipe(newTicketSchema)) body: NewTicket) {
    return this.tickets.create(customerId, body);
  }

  @Post(':id/messages')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Write in my request', description: 'A solved request opens again. The team’s reply clock starts if it wasn’t running.' })
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiBodyFrom(shopperMessageSchema)
  @ApiOk(shopperTicketSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_TICKET'], [409, 'TOO_MANY_MESSAGES'])
  write(@CustomerId() customerId: number, @TicketParam() id: number, @Body(new ZodPipe(shopperMessageSchema)) body: ShopperMessage) {
    return this.tickets.shopperMessage(customerId, id, body);
  }
}

/** Photos shoppers add to a request. */
@ApiTags('Shopper: support')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me/uploads')
export class MyUploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 12 } })
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0 } }))
  @ApiOperation({ summary: 'Upload a photo for a request', description: 'Form data with one file in the field "photo": JPG, PNG or WebP, up to 2 MB. Send the address back in the request’s photos.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['photo'], properties: { photo: { type: 'string', format: 'binary' } } } })
  @ApiOk(photoSchema, 'Saved', 201)
  @ApiErrors([400, 'NOT_A_PHOTO; NO_FILE'], [401, 'NO_TOKEN'], [413, 'TOO_LARGE: over 2 MB'])
  upload(@UploadedFile() file: UploadedPhoto | undefined) {
    if (!file) throw new BadRequestException({ code: 'NO_FILE', field: 'photo', message: 'Choose a photo.' });
    return this.uploads.savePhoto('tickets', file.buffer);
  }
}

/* ===================================================================== admin */

/** The admin's Support pages. Store teams see their stores' tickets and answer the store's questions with notes. */
@ApiTags('Admin: support')
@AdminRoute()
@Controller('admin/tickets')
export class AdminTicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get()
  @Can('tickets.view')
  @ApiOperation({ summary: 'Tickets', description: 'Open tickets and the ones solved in the last N days, for the stores this person may see. Tickets without a store only for people who see every store.' })
  @ApiQueryFrom(ticketListQuerySchema)
  @ApiOk(adminTicketListSchema)
  async list(@CurrentStaff() viewer: StaffPrincipal, @Query(new ZodPipe(ticketListQuerySchema)) query: TicketListQuery) {
    return { tickets: await this.tickets.adminList(viewer, query) };
  }

  @Get('helpers')
  @Can('tickets.view')
  @ApiOperation({ summary: 'People who can answer shoppers', description: 'Active staff whose role has tickets.reply: the choices in "Assign" and the "Assigned to" filter.' })
  @ApiOk(helperListSchema)
  async helpers(@CurrentStaff() viewer: StaffPrincipal) {
    return { helpers: await this.tickets.helpers(viewer) };
  }

  @Get(':id')
  @Can('tickets.view')
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiOk(adminTicketSchema)
  @ApiErrors([404, 'NO_TICKET'])
  get(@CurrentStaff() viewer: StaffPrincipal, @TicketParam() id: number) {
    return this.tickets.adminGet(viewer, id);
  }

  @Post()
  @Can('tickets.reply')
  @ApiOperation({ summary: 'Make a ticket for a phone call', description: 'Assigned to you and in progress. Same rules as a shopper’s request.' })
  @ApiBodyFrom(adminNewTicketSchema)
  @ApiOk(adminTicketSchema, 'Made', 201)
  @ApiErrors([400, 'INVALID_INPUT; NO_ORDER; NOT_IN_ORDER; TOO_MANY'], [404, 'NO_ORDER; NO_CUSTOMER'], [409, 'TICKET_OPEN'])
  create(@CurrentStaff() viewer: StaffPrincipal, @Body(new ZodPipe(adminNewTicketSchema)) body: AdminNewTicket) {
    return this.tickets.adminCreate(viewer, body);
  }

  @Post(':id/messages')
  @HttpCode(200)
  @Can('tickets.note')
  @ApiOperation({
    summary: 'Reply, add a note, or ask the store',
    description: 'reply (tickets.reply) stops the reply clock; waitForShopper moves it to "Waiting for shopper". note (tickets.note) only the team sees; from the store’s team it answers the store question. store (tickets.reply) asks the store.',
  })
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiBodyFrom(adminMessageSchema)
  @ApiOk(adminTicketSchema)
  @ApiErrors([400, 'INVALID_INPUT; NO_STORE'], [403, 'NOT_ALLOWED'], [404, 'NO_TICKET'], [409, 'TICKET_SOLVED; TOO_MANY_MESSAGES'])
  write(@CurrentStaff() viewer: StaffPrincipal, @TicketParam() id: number, @Body(new ZodPipe(adminMessageSchema)) body: AdminMessage) {
    return this.tickets.message(viewer, id, body);
  }

  @Patch(':id/assign')
  @Can('tickets.assign')
  @ApiOperation({ summary: 'Assign', description: 'To someone who can reply to shoppers and may see the ticket’s store, or to nobody (null).' })
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiBodyFrom(assignSchema)
  @ApiOk(adminTicketSchema)
  @ApiErrors([400, 'CANT_ASSIGN'], [404, 'NO_TICKET'], [409, 'TICKET_SOLVED'])
  assign(@CurrentStaff() viewer: StaffPrincipal, @TicketParam() id: number, @Body(new ZodPipe(assignSchema)) body: z.infer<typeof assignSchema>) {
    return this.tickets.assign(viewer, id, body.staffId);
  }

  @Post(':id/solve')
  @HttpCode(200)
  @Can('tickets.reply')
  @ApiOperation({ summary: 'Mark as solved', description: 'Not while a refund on this ticket waits for an admin (409 FIX_WAITING). The shopper sees it as solved; a new message from them opens it again.' })
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiOk(adminTicketSchema)
  @ApiErrors([404, 'NO_TICKET'], [409, 'FIX_WAITING; TICKET_SOLVED'])
  solve(@CurrentStaff() viewer: StaffPrincipal, @TicketParam() id: number) {
    return this.tickets.solve(viewer, id);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @Can('tickets.reply')
  @ApiOperation({ summary: 'Open again' })
  @ApiPathParam('id', 'Ticket number', 'TK-1001')
  @ApiOk(adminTicketSchema)
  @ApiErrors([404, 'NO_TICKET'], [409, 'TICKET_OPEN'])
  reopen(@CurrentStaff() viewer: StaffPrincipal, @TicketParam() id: number) {
    return this.tickets.reopen(viewer, id);
  }
}

/** Refunds and replacements, from an order or a ticket. */
@ApiTags('Admin: refunds')
@AdminRoute()
@Controller('admin')
export class AdminRefundsController {
  constructor(private readonly refunds: RefundsService) {}

  @Post('orders/:id/refunds')
  @Can('orders.refund')
  @ApiOperation({
    summary: 'Refund or replace',
    description: [
      'The amount is worked out here: what the shopper paid for those items, after the coupon’s share (whole = everything left, with delivery and handling). Never more than bought minus earlier refunds and replacements.',
      'When this order’s refunds and replacements together go above settings.refundLimit, it waits for someone with refunds.approve (people who have it are never stopped).',
      'Online payments are refunded through Razorpay (partial refunds work). Cash orders: support sends the money by UPI, this records it. A replacement is a free order for the same store: it takes stock, and the store packs it like any order.',
    ].join('\n\n'),
  })
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiBodyFrom(newFixSchema)
  @ApiOk(fixAnswerSchema, 'Made', 201)
  @ApiErrors(
    [400, 'INVALID_INPUT; NOT_IN_ORDER; NO_TICKET'], [403, 'NOT_ALLOWED'], [404, 'NO_ORDER'],
    [409, 'NOT_FINISHED; NOT_DELIVERED; NOT_PAID; NOT_REFUNDABLE; FIX_WAITING; TOO_MANY; NOTHING_LEFT; OUT_OF_STOCK; STORE_INACTIVE'], [502, 'REFUND_FAILED; NO_PAYMENT'],
  )
  create(@CurrentStaff() viewer: StaffPrincipal, @OrderParam() id: number, @Body(new ZodPipe(newFixSchema)) body: NewFix) {
    return this.refunds.create(viewer, id, body);
  }

  @Post('refunds/:id/approve')
  @HttpCode(200)
  @Can('refunds.approve')
  @ApiOperation({ summary: 'Approve a waiting refund or replacement', description: 'One conditional statement: if someone already answered, 409 FIX_MOVED. If Razorpay refuses, it waits again (502).' })
  @ApiPathParam('id', 'The refund’s id (fixes[].id on the order)', 1)
  @ApiOk(fixAnswerSchema)
  @ApiErrors([404, 'NO_REFUND; NO_ORDER'], [409, 'FIX_MOVED; OUT_OF_STOCK; STORE_INACTIVE'], [502, 'REFUND_FAILED'])
  approve(@CurrentStaff() viewer: StaffPrincipal, @IdParam() id: number) {
    return this.refunds.approve(viewer, id);
  }

  @Post('refunds/:id/decline')
  @HttpCode(200)
  @Can('refunds.approve')
  @ApiOperation({ summary: 'Decline a waiting refund or replacement', description: 'The person who asked sees the reason. The shopper is not told. The items can be given back again later.' })
  @ApiPathParam('id', 'The refund’s id', 1)
  @ApiBodyFrom(declineSchema)
  @ApiOk(adminOrderSchema)
  @ApiErrors([404, 'NO_REFUND; NO_ORDER'], [409, 'FIX_MOVED'])
  decline(@CurrentStaff() viewer: StaffPrincipal, @IdParam() id: number, @Body(new ZodPipe(declineSchema)) body: z.infer<typeof declineSchema>) {
    return this.refunds.decline(viewer, id, body.reason);
  }
}
