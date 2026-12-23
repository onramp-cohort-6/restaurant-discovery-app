import { z } from 'zod';

const optionSchema = z.object({ slug: z.string(), name: z.string() });

// GET /portal/areas: every area a branch can be in, grouped by city (Beirut
// first). Unlike GET /catalogue/options, it includes areas with no branch yet.
export const portalAreasResponseSchema = z.object({
  cities: z.array(z.object({ name: z.string(), areas: z.array(optionSchema) })),
});
export type PortalAreasResponse = z.infer<typeof portalAreasResponseSchema>;
