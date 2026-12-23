import { z } from 'zod';

// Postgres text can't hold a null byte: the query would fail with a 500
const noNullByte = (value: string) => !value.includes('\0');
const NO_NULL_BYTE = 'Must not contain a null byte';

// A required line of text: trimmed, not empty, at most `max` characters
export const portalLineSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Required')
    .max(max, `At most ${max} characters`)
    .refine(noNullByte, NO_NULL_BYTE);

// A slug picked from a list (an area, a cuisine, a tag)
export const portalSlugSchema = (message = 'Required') =>
  z.string().min(1, message).max(100).refine(noNullByte, NO_NULL_BYTE);

// An optional line of text: trimmed, and an empty one is saved as null
export const portalOptionalTextSchema = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .refine(noNullByte, NO_NULL_BYTE)
    .nullable()
    .transform((value) => (value ? value : null));
