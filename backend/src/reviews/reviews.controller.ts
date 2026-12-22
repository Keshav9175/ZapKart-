import { Body, Controller, Delete, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CustomerAuthGuard, CustomerId } from '../auth/customer-auth.guard.js';
import { ApiBodyFrom, ApiErrors, ApiOk, ApiPathParam, ApiQueryFrom } from '../common/openapi.js';
import { ZodPipe } from '../common/zod.pipe.js';
import {
  myReviewSchema, reviewInputSchema, reviewListQuerySchema, reviewListSchema, reviewSummarySchema, savedReviewSchema, type ReviewInput, type ReviewListQuery,
} from './reviews.schemas.js';
import { ReviewsService } from './reviews.service.js';

/** Anyone can read reviews. */
@ApiTags('Catalogue')
@Controller('products/:slug/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'Ratings and reviews of one product', description: 'Newest first. `summary` counts every review, not only this page.' })
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiQueryFrom(reviewListQuerySchema)
  @ApiOk(reviewListSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [404, 'NO_PRODUCT'])
  list(@Param('slug') slug: string, @Query(new ZodPipe(reviewListQuerySchema)) query: ReviewListQuery) {
    return this.reviews.list(slug, query);
  }
}

/** The logged-in shopper's own review of a product: at most one, so there is no review id in the address. */
@ApiTags('Shopper: reviews')
@ApiBearerAuth('shopper')
@UseGuards(CustomerAuthGuard)
@Controller('me/reviews/:slug')
export class MyReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'My review of a product, and whether I can write one' })
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiOk(myReviewSchema)
  @ApiErrors([401, 'NO_TOKEN; BAD_TOKEN'], [404, 'NO_PRODUCT'])
  mine(@CustomerId() customerId: number, @Param('slug') slug: string) {
    return this.reviews.mine(customerId, slug);
  }

  @Put()
  @ApiOperation({ summary: 'Write or change my review', description: 'Only for products that were delivered to me. Sending it again changes the same review.' })
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiBodyFrom(reviewInputSchema)
  @ApiOk(savedReviewSchema)
  @ApiErrors([400, 'INVALID_INPUT'], [401, 'NO_TOKEN'], [403, 'NOT_BOUGHT: not delivered to this shopper; BLOCKED'], [404, 'NO_PRODUCT'])
  save(@CustomerId() customerId: number, @Param('slug') slug: string, @Body(new ZodPipe(reviewInputSchema)) body: ReviewInput) {
    return this.reviews.save(customerId, slug, body);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete my review', description: 'Answers with the new average.' })
  @ApiPathParam('slug', 'Product slug', 'milk')
  @ApiOk(reviewSummarySchema)
  @ApiErrors([401, 'NO_TOKEN'], [404, 'NO_PRODUCT; NO_REVIEW'])
  remove(@CustomerId() customerId: number, @Param('slug') slug: string) {
    return this.reviews.remove(customerId, slug);
  }
}
