import { isDeepStrictEqual } from 'node:util';
import type { ImportHours } from './import-file';

/** What an update changed, as ImportItem.changes stores it. */
export type Changes = Record<string, { from: unknown; to: unknown }>;

/** The fields of `next` whose value differs from `current`, or null if none does. */
export function diff<T extends Record<string, unknown>>(
  current: T,
  next: T,
): Changes | null {
  const changes: Changes = {};
  for (const key of Object.keys(next)) {
    if (!isDeepStrictEqual(current[key], next[key])) {
      changes[key] = { from: current[key], to: next[key] };
    }
  }
  return Object.keys(changes).length ? changes : null;
}

/** Opening hours in a fixed order, so two lists compare equal whatever their order. */
export function sortedHours(hours: ImportHours[]): ImportHours[] {
  return [...hours]
    .map(({ dayOfWeek, opensAt, closesAt }) => ({
      dayOfWeek,
      opensAt,
      closesAt,
    }))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.opensAt - b.opensAt);
}

export interface CurrentTag {
  id: string;
  tagId: string;
  source: 'IMPORT' | 'OWNER' | 'AI' | 'ADMIN';
  active: boolean;
}

/**
 * The import manages only its own tags. It adds a wanted tag the branch has no row
 * for, and removes an active IMPORT tag the file no longer lists. A tag someone
 * removed (active = false) stays removed, and tags from owners, admins or AI stay.
 */
export function planTags(current: CurrentTag[], wantedTagIds: string[]) {
  const wanted = new Set(wantedTagIds);
  const known = new Set(current.map((t) => t.tagId));
  return {
    add: [...wanted].filter((tagId) => !known.has(tagId)),
    remove: current
      .filter((t) => t.source === 'IMPORT' && t.active && !wanted.has(t.tagId))
      .map((t) => t.id),
  };
}

/** A run fails if every restaurant failed, and is PARTIAL if some did. */
export function runStatus(restaurants: number, failedRestaurants: number) {
  if (restaurants > 0 && failedRestaurants === restaurants)
    return 'FAILED' as const;
  return failedRestaurants > 0 ? ('PARTIAL' as const) : ('SUCCEEDED' as const);
}
