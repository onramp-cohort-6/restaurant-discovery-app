// How a review's author appears to diners: a diner's first name and initial
// ("Maya Member" -> "Maya M."), an imported review's name as listed, or null
// once the author's account is deleted
export function reviewAuthorName(row: {
  source: 'DINER' | 'IMPORT';
  authorName: string | null;
  firstName: string | null;
  lastName: string | null;
}): string | null {
  if (row.source === 'IMPORT') {
    return row.authorName;
  }
  if (!row.firstName) {
    return null;
  }
  // Not charAt(0), which cuts a character such as 𠮷 in half
  const [initial] = row.lastName ?? '';
  return initial ? `${row.firstName} ${initial.toUpperCase()}.` : row.firstName;
}
