import { z } from 'zod';

// A row ID in a URL path, such as /branches/:id. Our IDs are UUIDs, so
// anything else is a bad request (400), not a missing row (404).
export const idSchema = z.uuid();
export type Id = z.infer<typeof idSchema>;
