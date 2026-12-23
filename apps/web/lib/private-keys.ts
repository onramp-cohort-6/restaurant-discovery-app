// SWR keys that hold one account's private data. Signing out, or another
// account signing in, clears these; public data (browse, branch and
// restaurant pages) stays cached and on screen. A new signed-in resource adds
// its path here.
const PRIVATE_PATHS = ['/claims', '/admin', '/portal'];

export function isPrivateKey(key: unknown): boolean {
  return (
    typeof key === 'string' &&
    PRIVATE_PATHS.some(
      (path) =>
        key === path ||
        key.startsWith(`${path}/`) ||
        key.startsWith(`${path}?`),
    )
  );
}
