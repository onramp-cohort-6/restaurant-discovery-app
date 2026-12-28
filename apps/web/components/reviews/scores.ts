import type { BranchScores, MyReview } from '@repo/contracts';

// The optional ratings, in the order the pages show them
export const SCORES = [
  { key: 'food', field: 'foodRating', label: 'Food' },
  { key: 'service', field: 'serviceRating', label: 'Service' },
  { key: 'value', field: 'valueRating', label: 'Value' },
  {
    key: 'quiet',
    field: 'quietRating',
    label: 'Quiet',
    hint: '5 is very quiet',
  },
] as const satisfies {
  key: keyof BranchScores;
  field: keyof MyReview;
  label: string;
  hint?: string;
}[];
