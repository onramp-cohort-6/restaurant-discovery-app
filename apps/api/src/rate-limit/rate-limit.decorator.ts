import { SetMetadata } from '@nestjs/common';
import type { RateLimitPolicyName } from './rate-limit.constants';

export const RATE_LIMIT_KEY = 'rateLimit';

/**
 * Limits how often one caller can reach a route or a whole controller. The
 * policies and their limits are in `rate-limit.constants.ts`.
 */
export const RateLimit = (policy: RateLimitPolicyName) =>
  SetMetadata(RATE_LIMIT_KEY, policy);
