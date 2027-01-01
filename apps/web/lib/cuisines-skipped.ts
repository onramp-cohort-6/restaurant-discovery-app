// Remembers who chose "Skip for now" on the cuisine picker, so signing in
// again doesn't ask twice. Per browser: another device asks once more.
const key = (userId: string) => `tawla:cuisines-skipped:${userId}`;

export function rememberCuisinesSkipped(userId: string) {
  try {
    localStorage.setItem(key(userId), '1');
  } catch {
    // Storage blocked: the picker shows at the next sign-in too
  }
}

export function hasSkippedCuisines(userId: string): boolean {
  try {
    return localStorage.getItem(key(userId)) !== null;
  } catch {
    return false;
  }
}
