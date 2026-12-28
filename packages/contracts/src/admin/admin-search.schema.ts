import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common';

// The admin lists' search box; an empty one means no search
export const adminSearchSchema = z
  .string()
  .trim()
  .max(100)
  .refine(noNullByte, NO_NULL_BYTE)
  .transform((value) => value || undefined)
  .optional();
