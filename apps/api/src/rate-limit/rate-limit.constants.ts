import type { Request } from 'express';

export type RateLimitPolicyName = 'browse' | 'magic-link';

export interface RateLimitRule {
  /** Part of the Redis key, so each rule keeps its own count */
  name: string;
  limit: number;
  windowSeconds: number;
  /** Who the rule counts; undefined skips the rule for this request */
  trackBy: (request: Request) => string | undefined;
}

const byIp = (request: Request): string | undefined => request.ip;

const byEmail = (request: Request): string | undefined => {
  const email = (request.body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' && email.trim()
    ? email.trim().toLowerCase()
    : undefined;
};

const FIFTEEN_MINUTES = 15 * 60;

/**
 * Every rule of a policy counts each request; one over its limit refuses it
 * with 429. Fixed windows: a count starts at the first request and resets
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
    'magic-link': [
      { name: 'ip', limit: 30, windowSeconds: FIFTEEN_MINUTES, trackBy: byIp },
      {
        name: 'email',
        limit: 3,
        windowSeconds: FIFTEEN_MINUTES,
        trackBy: byEmail,
      },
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
