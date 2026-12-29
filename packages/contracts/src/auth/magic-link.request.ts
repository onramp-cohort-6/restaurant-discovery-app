import { z } from 'zod';

// The longest address email allows (RFC 5321)
export const EMAIL_MAX = 254;

// Request for POST /auth/magic-link
export const magicLinkRequestSchema = z.object({
  // Normalize before validating so surrounding whitespace is not an error
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(EMAIL_MAX, `At most ${EMAIL_MAX} characters`)
    .pipe(z.email()),
});
export type MagicLinkRequest = z.infer<typeof magicLinkRequestSchema>;
