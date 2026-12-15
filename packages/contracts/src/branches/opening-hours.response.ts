import { z } from 'zod';

// One opening period of a branch, in Asia/Beirut time. A day can have
// several (lunch and dinner); a day with none is closed.
export const openingHoursSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6), // 0 = Sunday
  opensAt: z.number().int().min(0).max(1439), // Minutes after midnight
  closesAt: z.number().int().min(1).max(2880), // Above 1440: after midnight
});
export type OpeningHours = z.infer<typeof openingHoursSchema>;
