import { z } from 'zod';
import { NO_NULL_BYTE, noNullByte } from '../common';
import { magicLinkRequestSchema } from './magic-link.request';

export const PERSON_NAME_MAX = 50;

const LINE_BREAK = /[\n\v\f\r\u0085\u2028\u2029]/;

const nameSchema = (required: string) =>
  z
    .string()
    .trim()
    .min(1, required)
    .max(PERSON_NAME_MAX, `At most ${PERSON_NAME_MAX} characters`)
    .refine((name) => !LINE_BREAK.test(name), 'Must be on one line')
    .refine(noNullByte, NO_NULL_BYTE);

// Request for POST /auth/sign-up. The email follows the same rules as sign-in.
export const signUpRequestSchema = magicLinkRequestSchema.extend({
  firstName: nameSchema('Enter your first name'),
  lastName: nameSchema('Enter your last name'),
});
export type SignUpRequest = z.infer<typeof signUpRequestSchema>;
