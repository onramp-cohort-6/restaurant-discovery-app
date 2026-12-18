import { z } from 'zod';

// URL-safe identifier of a cuisine, area or tag, e.g. "mar-mikhael"
export const slugSchema = z
  .string()
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export type Slug = z.infer<typeof slugSchema>;
