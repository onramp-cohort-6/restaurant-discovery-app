import { z } from 'zod';

const optionSchema = z.object({ slug: z.string(), name: z.string() });

// One opening period. A day can have several (lunch and dinner) or none
// (closed). Minutes after midnight in Asia/Beirut; closesAt above 1440 means
// closing after midnight.
export const openingHoursSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6), // 0 = Sunday
  opensAt: z.number().int().min(0).max(1439),
  closesAt: z.number().int().min(1).max(2880),
});
export type OpeningHours = z.infer<typeof openingHoursSchema>;

// The average of one optional rating, with how many there are. Null below 5: an
// average of two or three says little about the place.
const scoreSchema = z
  .object({ average: z.number(), count: z.number().int() })
  .nullable();

export const branchScoresSchema = z.object({
  food: scoreSchema,
  service: scoreSchema,
  value: scoreSchema,
  quiet: scoreSchema,
});
export type BranchScores = z.infer<typeof branchScoresSchema>;

// GET /branches/:id: the public branch page. Its reviews come from
// GET /branches/:id/reviews.
export const branchDetailResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  restaurant: z.object({
    id: z.uuid(),
    name: z.string(),
    claimed: z.boolean(),
    branchCount: z.number().int(), // Branches diners can see, this one included
  }),
  cuisine: optionSchema,
  area: z.object({ slug: z.string(), name: z.string(), city: z.string() }),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  mapUrl: z.string().nullable(),
  avgPricePerPerson: z.number().int().nullable(), // USD
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  scores: branchScoresSchema,
  tags: z.array(optionSchema),
  // Sorted by day, then by opening time
  openingHours: z.array(openingHoursSchema),
  // Minutes after midnight (0-1439, Asia/Beirut) when the branch closes, or
  // null when it is closed now
  openUntil: z.number().int().min(0).max(1439).nullable(),
});
export type BranchDetailResponse = z.infer<typeof branchDetailResponseSchema>;
