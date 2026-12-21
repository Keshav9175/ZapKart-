import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { StaffPrincipal } from '../access/access.service.js';
import { AdminRoute, Can, CurrentStaff } from '../access/staff-auth.guard.js';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam, ApiQueryFrom } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import {
  adminListQuerySchema, adminOrderListSchema, adminOrderSchema, cancelSchema, moveOrderSchema, orderListSchema, orderNumber, orderSchema, paymentEndedSchema,
  placedSchema, placeOrderSchema, verifyPaymentSchema,
  type AdminListQuery, type MoveOrder, type PlaceOrder, type VerifyPayment,
} from './orders.schemas.js';
import { OrdersService } from './orders.service.js';

/** :id in the URL: "ZK-10001" or 10001. */
const OrderParam = () => Param('id', new ZodPipe(orderNumber));
/** A new random id (crypto.randomUUID()) for every checkout try. */
const keySchema = z.uuid();
const checkKey = (key: string | undefined) => {
  const result = keySchema.safeParse(key);
  if (!result.success) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'Idempotency-Key', message: 'Send an Idempotency-Key header: a new UUID for each checkout try.' });
  return result.data;
};

/** The logged-in shopper's orders and payments. */
@ApiTags('Shopper: orders')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  @ApiOperation({
    summary: 'Place an order',
    description: [
      'Prices come from the database, never from the browser. Stock is taken in the same transaction as the order is saved: if a size runs out, nothing is saved (409 OUT_OF_STOCK, with productId and left).',
      'Cash on delivery: the order goes to the store at once. Online: `payment` comes back; open the Razorpay window with it, then call /orders/{id}/payment. The store sees the order only once it is paid.',
      'The same Idempotency-Key twice gives back the first order instead of making a second one.',
    ].join('\n\n'),
  })
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'A new UUID for each checkout try.', example: '3b241101-e2bb-4255-8caf-4136c566a962' })
  @ApiBodyFrom(placeOrderSchema)
  @ApiOk(placedSchema, 'Placed', 201)
  @ApiErrors(
    [400, 'INVALID_INPUT; NO_STORE; TOO_SMALL; TOO_MANY; NO_CASH'], [401, 'NO_TOKEN'], [403, 'BLOCKED'], [404, 'NO_ADDRESS'],
    [409, 'OUT_OF_STOCK; NOT_AVAILABLE; PRICE_CHANGED; STORE_CLOSED'], [503, 'PAYMENT_UNREACHABLE; NO_ONLINE_PAYMENT'],
  )
  place(@CustomerId() customerId: number, @Headers('idempotency-key') key: string | undefined, @Body(new ZodPipe(placeOrderSchema)) body: PlaceOrder) {
    return this.orders.place(customerId, checkKey(key), body);
  }

  @Get()
  @ApiOperation({ summary: 'My orders', description: 'Newest first, up to 100. Orders whose payment failed were never placed and are left out.' })
  @ApiOk(orderListSchema)
  async list(@CustomerId() customerId: number) {
    return { orders: await this.orders.listMine(customerId) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'One of my orders', description: 'Ask again every few seconds while it is on its way: the status changes as the store works on it.' })
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiOk(orderSchema)
  @ApiErrors([404, 'NO_ORDER'])
  get(@CustomerId() customerId: number, @OrderParam() id: number) {
    return this.orders.getMine(customerId, id);
  }

  @Post(':id/payment')
  @HttpCode(200)
  @ApiOperation({ summary: 'The payment window said "paid"', description: 'Send what Razorpay gave the window. The signature is checked and Razorpay is asked before the order counts as paid. Safe to send twice.' })
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiBodyFrom(verifyPaymentSchema)
  @ApiOk(orderSchema)
  @ApiErrors([400, 'BAD_SIGNATURE'], [404, 'NO_ORDER; NO_PAYMENT'], [503, 'PAYMENT_UNREACHABLE'])
  verify(@CustomerId() customerId: number, @OrderParam() id: number, @Body(new ZodPipe(verifyPaymentSchema)) body: VerifyPayment) {
    return this.orders.verifyPayment(customerId, id, body);
  }

  @Post(':id/payment/ended')
  @HttpCode(200)
  @ApiOperation({ summary: 'The payment window closed without paying', description: 'Razorpay is asked first (the money may have gone through). If not, the order is cancelled and its stock goes back. Without this call, the server does the same by itself after 15 minutes.' })
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiBodyFrom(paymentEndedSchema)
  @ApiOk(orderSchema)
  @ApiErrors([404, 'NO_ORDER'])
  ended(@CustomerId() customerId: number, @OrderParam() id: number, @Body(new ZodPipe(paymentEndedSchema)) body: { reason: 'closed' | 'failed' }) {
    return this.orders.paymentEnded(customerId, id, body.reason);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel my order', description: 'Until it is packed. Stock goes back to the shelf; money paid online is refunded.' })
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiBodyFrom(cancelSchema)
  @ApiOk(orderSchema)
  @ApiErrors([404, 'NO_ORDER'], [409, 'TOO_LATE; PAYMENT_OPEN'])
  cancel(@CustomerId() customerId: number, @OrderParam() id: number, @Body(new ZodPipe(cancelSchema)) body: { reason: string }) {
    return this.orders.cancelMine(customerId, id, body.reason);
  }
}

/** Orders in the admin panel. Store staff only ever see their own stores' orders. */
@ApiTags('Admin: orders')
@AdminRoute()
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @Can('orders.view')
  @ApiOperation({ summary: 'Orders', description: 'Newest first: every active order, and finished ones from the last N days (default 30). Orders still waiting for payment are not shown.' })
  @ApiQueryFrom(adminListQuerySchema)
  @ApiOk(adminOrderListSchema)
  async list(@CurrentStaff() viewer: StaffPrincipal, @Query(new ZodPipe(adminListQuerySchema)) query: AdminListQuery) {
    return { orders: await this.orders.adminList(viewer, query) };
  }

  @Get(':id')
  @Can('orders.view')
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiOk(adminOrderSchema)
  @ApiErrors([404, 'NO_ORDER'])
  get(@CurrentStaff() viewer: StaffPrincipal, @OrderParam() id: number) {
    return this.orders.adminGet(viewer, id);
  }

  @Patch(':id/status')
  @Can('orders.view')
  @ApiOperation({
    summary: 'Move an order one step',
    description: 'placed → accepted → packed → out_for_delivery (with the rider) → delivered, needs orders.pack. cancelled (with a reason) before packing, needs orders.cancel: stock goes back and online payments are refunded. Cash orders become paid when delivered.',
  })
  @ApiPathParam('id', 'Order number', 'ZK-10001')
  @ApiBodyFrom(moveOrderSchema)
  @ApiOk(adminOrderSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [403, 'NOT_ALLOWED'], [404, 'NO_ORDER'], [409, 'ORDER_MOVED: someone else changed it first'])
  move(@CurrentStaff() viewer: StaffPrincipal, @OrderParam() id: number, @Body(new ZodPipe(moveOrderSchema)) body: MoveOrder) {
    return this.orders.move(viewer, id, body);
  }
}
