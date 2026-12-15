// The name shown on a review. Diners appear as first name and last initial
// ("Rita Saab" -> "Rita S."), so the public page doesn't carry full names.
// Imported reviews keep the name they were imported with. The author's
// account may be gone (Review.userId is SetNull).
export function reviewAuthorName(
  userName: string | null,
  importedName: string | null,
): string {
  if (importedName) {
    return importedName;
  }
  const [first, ...rest] = (userName ?? '').trim().split(/\s+/);
  if (!first) {
    return 'Former member';
  }
  const last = rest.at(-1);
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first;
}
