import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common/no-null-byte';

export const REVIEW_BODY_MAX_LENGTH = 2_000;

const ratingSchema = z
  .number('Choose a rating from 1 to 5')
  .int()
  .min(1)
  .max(5);

// POST /branches/:id/reviews. The overall rating and the text are required.
// The four scores are optional: leave one out, or send null, if it isn't rated.
export const reviewCreateRequestSchema = z.object({
  rating: ratingSchema,
  foodRating: ratingSchema.nullish(),
  serviceRating: ratingSchema.nullish(),
  valueRating: ratingSchema.nullish(),
  quietRating: ratingSchema.nullish(),
  body: z
    .string()
    .trim()
    .min(1, 'Write a few words about your visit')
    .max(
      REVIEW_BODY_MAX_LENGTH,
      `Keep your review to ${REVIEW_BODY_MAX_LENGTH.toLocaleString('en-US')} characters`,
    )
    .refine(noNullByte, NO_NULL_BYTE),
});
export type ReviewCreateRequest = z.infer<typeof reviewCreateRequestSchema>;
