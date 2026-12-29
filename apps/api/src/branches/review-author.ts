// How a review's author appears to diners: a diner's first name and initial
// ("Maya Member" -> "Maya M."), an imported review's name as listed, or null
// once the author's account is deleted
export function reviewAuthorName(row: {
  source: 'DINER' | 'IMPORT';
  authorName: string | null;
  userName: string | null;
}): string | null {
  if (row.source === 'IMPORT') {
    return row.authorName;
  }
  if (!row.userName) {
    return null;
  }
  const [first = '', last = ''] = row.userName.trim().split(/\s+/);
  return last ? `${first} ${last.charAt(0).toUpperCase()}.` : first || null;
}

// How the staff member who replied appears: their first name, or null once
// their account is deleted
export function replyAuthorName(name: string | null): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}
