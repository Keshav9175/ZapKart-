import { z } from 'zod';

/** What the shopper sends. Only the stars are needed. */
export const reviewInputSchema = z.object({
  rating: z.number({ error: 'Choose 1 to 5 stars.' }).int('Choose 1 to 5 stars.').min(1, 'Choose 1 to 5 stars.').max(5, 'Choose 1 to 5 stars.').meta({ example: 5 }),
  title: z.string().trim().max(80, 'Keep the title under 80 letters.').default('').meta({ example: 'Always cold when it arrives' }),
  text: z.string().trim().max(1000, 'Keep the review under 1,000 letters.').default('').meta({ example: 'Packets never leak and the date is always fresh.' }),
});

export const reviewListQuerySchema = z.object({
  after: z.string().regex(/^[0-9a-f]{24}$/, 'Not a review id').optional().describe('The `next` of the page before. Leave out for the newest reviews.'),
  limit: z.coerce.number().int().min(1).max(50).default(10).describe('How many reviews, 1 to 50'),
});

export const reviewSchema = z.object({
  id: z.string().meta({ example: '66f0c2a4e1b2c3d4e5f60718' }),
  name: z.string().meta({ example: 'Sneha P.' }),
  rating: z.number().meta({ example: 5 }),
  title: z.string(),
  text: z.string(),
  at: z.string().meta({ description: 'When it was written', example: '2026-12-22T09:30:00.000Z' }),
});

export const reviewSummarySchema = z.object({
  rating: z.number().meta({ description: 'Average with one decimal. 0 = no ratings yet', example: 4.6 }),
  count: z.number().meta({ example: 12 }),
  stars: z.array(z.number()).length(5).meta({ description: 'How many gave 5, 4, 3, 2 and 1 stars', example: [8, 3, 1, 0, 0] }),
});

export const reviewListSchema = z.object({
  summary: reviewSummarySchema,
  reviews: z.array(reviewSchema),
  next: z.string().nullable().meta({ description: 'Send it as `after` for more. null = that was all' }),
});

export const myReviewSchema = z.object({
  canReview: z.boolean().meta({ description: 'true when the product was delivered to this shopper' }),
  review: reviewSchema.nullable(),
});

export const savedReviewSchema = z.object({ review: reviewSchema, summary: reviewSummarySchema });

export type ReviewInput = z.infer<typeof reviewInputSchema>;
export type ReviewListQuery = z.infer<typeof reviewListQuerySchema>;
export type ReviewView = z.infer<typeof reviewSchema>;
export type ReviewSummaryView = z.infer<typeof reviewSummarySchema>;
