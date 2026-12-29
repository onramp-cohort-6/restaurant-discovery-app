import { z } from 'zod';

// Response from POST /auth/sign-up: the same whether or not the email already
// has an account
export const signUpResponseSchema = z.object({
  success: z.boolean(),
});
export type SignUpResponse = z.infer<typeof signUpResponseSchema>;
