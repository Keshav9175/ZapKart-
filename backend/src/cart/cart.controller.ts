import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { cartInputSchema, cartSchema, type CartInput } from './cart.schemas.js';
import { CartService } from './cart.service.js';

@ApiTags('Shopper: cart')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me/cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  @ApiOperation({ summary: 'My saved cart', description: 'No prices: read them from GET /catalog. Sizes that are no longer sold are left out.' })
  @ApiOk(cartSchema)
  @ApiErrors([401, 'NO_TOKEN; TOKEN_EXPIRED'])
  get(@CustomerId() customerId: number) {
    return this.cart.get(customerId);
  }

  @Put()
  @ApiOperation({ summary: 'Save my cart', description: 'Send the whole cart; it takes the place of the saved one. An empty list empties it.' })
  @ApiBodyFrom(cartInputSchema)
  @ApiOk(cartSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [401, 'NO_TOKEN; TOKEN_EXPIRED'])
  replace(@CustomerId() customerId: number, @Body(new ZodPipe(cartInputSchema)) body: CartInput) {
    return this.cart.replace(customerId, body);
  }

  @Post('merge')
  @HttpCode(200)
  @ApiOperation({ summary: 'Join a guest’s cart with my saved cart', description: 'The website sends this once, right after log in. The same size in both keeps the bigger number.' })
  @ApiBodyFrom(cartInputSchema)
  @ApiOk(cartSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [401, 'NO_TOKEN; TOKEN_EXPIRED'])
  merge(@CustomerId() customerId: number, @Body(new ZodPipe(cartInputSchema)) body: CartInput) {
    return this.cart.merge(customerId, body);
  }
}
