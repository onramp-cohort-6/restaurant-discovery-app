export interface ExistingBranchTag {
  id: string;
  tagId: string;
  active: boolean;
}

export interface TagChanges {
  /** Rows to turn off: imports and AI never bring them back */
  deactivate: string[];
  /** Removed rows the staff picked again: back on, now from the owner */
  reactivate: string[];
  /** Tags the branch never had: new rows from the owner */
  create: string[];
}

/**
 * What to change so a branch's active tags are exactly `wantedTagIds`. A tag
 * that is already active keeps its source (an imported tag stays IMPORT).
 */
export function planTagChanges(
  existing: readonly ExistingBranchTag[],
  wantedTagIds: readonly string[],
): TagChanges {
  const wanted = new Set(wantedTagIds);
  const known = new Set(existing.map((row) => row.tagId));
  return {
    deactivate: existing
      .filter((row) => row.active && !wanted.has(row.tagId))
      .map((row) => row.id),
    reactivate: existing
      .filter((row) => !row.active && wanted.has(row.tagId))
      .map((row) => row.id),
    create: [...wanted].filter((tagId) => !known.has(tagId)),
  };
}
