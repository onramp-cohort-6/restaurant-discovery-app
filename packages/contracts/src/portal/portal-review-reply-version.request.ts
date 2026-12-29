import { z } from 'zod';

// The reply's updatedAt as the caller last saw it. An edit or a delete is
// refused with a 409 if someone else changed the reply since. A delete sends it
// in the query: DELETE /portal/reviews/:id/reply?updatedAt=
export const portalReviewReplyVersionSchema = z.object({
  updatedAt: z.iso.datetime(),
});
export type PortalReviewReplyVersion = z.infer<
  typeof portalReviewReplyVersionSchema
>;
