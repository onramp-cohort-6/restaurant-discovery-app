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
  return row.lastName
    ? `${row.firstName} ${row.lastName.charAt(0).toUpperCase()}.`
    : row.firstName;
}
