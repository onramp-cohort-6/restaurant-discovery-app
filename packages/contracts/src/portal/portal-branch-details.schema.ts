import { z } from 'zod';
import {
  portalLineSchema,
  portalOptionalTextSchema,
  portalSlugSchema,
} from './portal-text.schema';

// The import's limits (packages/database/prisma/import/import-file.ts), so
// an imported branch can be saved without shortening anything
export const BRANCH_NAME_MAX = 200;
export const BRANCH_PHONE_MAX = 50;
export const BRANCH_MAP_URL_MAX = 2000;
export const MAX_PRICE_PER_PERSON = 10_000;

// A branch's details, as the owner portal edits them. An empty optional
// field is saved as null.
export const portalBranchDetailsSchema = z.object({
  name: portalLineSchema(BRANCH_NAME_MAX),
  areaSlug: portalSlugSchema('Pick an area'),
  address: portalOptionalTextSchema(200),
  phone: portalOptionalTextSchema(BRANCH_PHONE_MAX),
  mapUrl: portalOptionalTextSchema(BRANCH_MAP_URL_MAX).refine(
    (value) => value === null || /^https?:\/\/\S+$/i.test(value),
    'Enter a link that starts with https://',
  ),
  avgPricePerPerson: z
    .number()
    .int('Whole dollars only')
    .min(1, 'At least $1')
    .max(MAX_PRICE_PER_PERSON, `At most $${MAX_PRICE_PER_PERSON}`)
    .nullable(),
});
