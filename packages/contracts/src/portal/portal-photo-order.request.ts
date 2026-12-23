import { z } from 'zod';

// Photos a branch can hold
export const MAX_BRANCH_PHOTOS = 12;

// PATCH /portal/branches/:id/photos: every photo of the branch, in the new
// order. The first is the cover.
export const portalPhotoOrderRequestSchema = z.object({
  photoIds: z.array(z.uuid()).max(MAX_BRANCH_PHOTOS),
});
export type PortalPhotoOrderRequest = z.infer<
  typeof portalPhotoOrderRequestSchema
>;
