import { magicLinkRequestSchema, signUpRequestSchema } from '@repo/contracts';
import type { Request } from 'express';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard';

export type RateLimitPolicyName =
  'browse' | 'magic-link' | 'sign-up' | 'ai-search';

export interface RateLimitRule {
  /** Part of the Redis key, so each rule keeps its own count */
  name: string;
  limit: number;
  windowSeconds: number;
  /** Who the rule counts; undefined skips the rule for this request */
  trackBy: (request: Request) => string | undefined;
}

const byIp = (request: Request): string | undefined => request.ip;

// Only an address the endpoint would accept, normalised the same way: text
// that fails validation gets a 400 and shouldn't create a Redis key
const byEmail = (request: Request): string | undefined => {
  const parsed = magicLinkRequestSchema.safeParse(request.body);
  return parsed.success ? parsed.data.email : undefined;
};

// The whole form: a sign-up refused with a 400 sends no email, so it doesn't count
const bySignUpEmail = (request: Request): string | undefined => {
  const parsed = signUpRequestSchema.safeParse(request.body);
  return parsed.success ? parsed.data.email : undefined;
};

// Set by AuthGuard, which runs before the rate limits (see AppModule)
const byUser = (request: AuthenticatedRequest): string | undefined =>
  request.user?.id;

const FIFTEEN_MINUTES = 15 * 60;

/**
 * A policy's rules run in order and stop at the first one over its limit,
 * which refuses the request with 429: a request refused by IP never spends
 * the email address's allowance. Fixed windows: a count starts at the first request and resets
 * `windowSeconds` later.
 */
export const RATE_LIMIT_POLICIES: Record<RateLimitPolicyName, RateLimitRule[]> =
  {
    // Anonymous browse traffic. Keyword search fires on Enter, so a person
    // stays far below this; it stops scripts scraping the catalogue.
    browse: [{ name: 'ip', limit: 120, windowSeconds: 60, trackBy: byIp }],
    // Each request can send an email: per address so one inbox can't be
    // flooded from many IPs, and per IP against scripts. The IP limit is loose
    // because a demo room, a campus or a mobile carrier puts many people
    // behind one IP.
    // IP first, so a refusal stops before the email count
    'magic-link': [
      { name: 'ip', limit: 30, windowSeconds: FIFTEEN_MINUTES, trackBy: byIp },
      {
        name: 'email',
        limit: 3,
        windowSeconds: FIFTEEN_MINUTES,
        trackBy: byEmail,
      },
    ],
    // Apart from magic-link, so trying to sign in without an account doesn't
    // use up the sign-up that follows
    'sign-up': [
      { name: 'ip', limit: 30, windowSeconds: FIFTEEN_MINUTES, trackBy: byIp },
      {
        name: 'email',
        limit: 3,
        windowSeconds: FIFTEEN_MINUTES,
        trackBy: bySignUpEmail,
      },
    ],
    // Each search calls OpenAI. The daily limit gives failed searches back, so
    // this is what stops someone repeating one that always fails. Per user, as
    // a demo room shares one IP; admins have no daily limit, but do have this.
    // Minute first, so its refusals don't use up the hour
    'ai-search': [
      { name: 'minute', limit: 10, windowSeconds: 60, trackBy: byUser },
      { name: 'hour', limit: 60, windowSeconds: 60 * 60, trackBy: byUser },
    ],
  };

export interface RateLimitOptions {
  enabled: boolean;
  /** Start of every Redis key; e2e tests use their own */
  keyPrefix: string;
}

export const RATE_LIMIT_OPTIONS = Symbol('RATE_LIMIT_OPTIONS');
export const RATE_LIMIT_REDIS = Symbol('RATE_LIMIT_REDIS');

/** Off while tests run (Jest sets NODE_ENV=test), so suites never get a 429 */
export function rateLimitOptionsFor(
  nodeEnv: string | undefined,
): RateLimitOptions {
  return { enabled: nodeEnv !== 'test', keyPrefix: 'ratelimit:' };
}
