import type { Prisma } from '@repo/db';
import { escapeLike } from '../branches/branch-search.query';

export interface PersonName {
  firstName: string;
  lastName: string;
}

export const personNameSelect = {
  firstName: true,
  lastName: true,
} satisfies Prisma.UserSelect;

// The last name can be empty on accounts older than the two columns
export function fullName({ firstName, lastName }: PersonName): string {
  return `${firstName} ${lastName}`.trim();
}

/** Every word typed is in the first or the last name, so a full name matches */
export function nameContains(q: string): Prisma.UserWhereInput {
  return {
    AND: q
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => {
        const text = {
          contains: escapeLike(word),
          mode: 'insensitive' as const,
        };
        return { OR: [{ firstName: text }, { lastName: text }] };
      }),
  };
}
