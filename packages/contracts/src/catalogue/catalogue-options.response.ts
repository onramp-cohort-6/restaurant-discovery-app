import { z } from 'zod';

const optionSchema = z.object({
  slug: z.string(),
  name: z.string(),
});

// GET /catalogue/options: the lists behind the browse filters (and the sign-up
// cuisine picker). Cuisines by name with "Other" last; cities with Beirut
// first, then by name; each city's areas by name, even those
// with no branch: an old link to one still needs its name.
export const catalogueOptionsResponseSchema = z.object({
  cuisines: z.array(optionSchema),
  cities: z.array(
    z.object({
      name: z.string(),
      areas: z.array(optionSchema),
    }),
  ),
  tags: z.array(optionSchema),
});
export type CatalogueOptionsResponse = z.infer<
  typeof catalogueOptionsResponseSchema
>;
export type CatalogueOption = z.infer<typeof optionSchema>;
