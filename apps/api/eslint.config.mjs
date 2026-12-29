import { nestJsConfig } from '@repo/eslint-config/nest-js';

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nestJsConfig,
  {
    files: ['src/**/*.ts'],
    rules: {
      // `prisma` from @repo/db connects as the owner, for the seed and imports:
      // in the API it would skip row-level security
      'no-restricted-imports': [
        'error',
        {
          name: '@repo/db',
          importNames: ['prisma'],
          message: 'Use PrismaService, so row-level security applies.',
        },
      ],
    },
  },
];
