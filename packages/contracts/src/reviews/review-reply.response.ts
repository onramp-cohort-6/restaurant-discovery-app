import { z } from 'zod';
import { dateSchema } from '../common/date.schema';

// The restaurant's public reply to a review: one per review
export const reviewReplySchema = z.object({
  body: z.string(),
  createdAt: dateSchema,
  authorName: z.string().nullable(), // First name, null once deleted
});
export type ReviewReply = z.infer<typeof reviewReplySchema>;
