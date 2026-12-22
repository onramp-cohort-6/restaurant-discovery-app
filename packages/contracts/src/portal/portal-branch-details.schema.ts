import { z } from 'zod';
import { portalLineSchema, portalOptionalTextSchema } from './portal-text.schema';

export const BRANCH_NAME_MAX = 120;
export const MAX_PRICE_PER_PERSON = 1000;

// A branch's details, as the owner portal edits them (shared by create and
// update). An empty optional field is saved as null.
export const portalBranchDetailsSchema = z.object({
  name: portalLineSchema(BRANCH_NAME_MAX),
  areaSlug: z.string().min(1, 'Pick an area').max(100),
  address: portalOptionalTextSchema(200),
  phone: portalOptionalTextSchema(40),
  mapUrl: portalOptionalTextSchema(500).refine(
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
