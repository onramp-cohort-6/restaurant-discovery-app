// SWR keys that hold one account's private data. Signing out, or another
// account signing in, clears these; public data (browse, branch and
// restaurant pages) stays cached and on screen. A new signed-in resource adds
// its path here.
const PRIVATE_PATHS = [
  '/claims',
  '/admin',
  '/portal',
  '/reviews/mine',
  '/ai-search',
];

// Private data under a public path: whether the diner can review a branch,
// with the review they wrote there this week
const PRIVATE_PATTERNS = [/^\/branches\/[^/?]+\/review-eligibility$/];

export function isPrivateKey(key: unknown): boolean {
  return (
    typeof key === 'string' &&
    (PRIVATE_PATHS.some(
      (path) =>
        key === path ||
        key.startsWith(`${path}/`) ||
        key.startsWith(`${path}?`),
    ) ||
      PRIVATE_PATTERNS.some((pattern) => pattern.test(key)))
  );
}
