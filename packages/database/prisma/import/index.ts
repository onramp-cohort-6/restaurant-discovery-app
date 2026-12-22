// npm run db:import [-- <file>]: imports the real listings from the git-ignored
// packages/database/data/ folder. Safe to re-run: records are matched by
// externalId, and claimed restaurants are skipped.
import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { prisma } from '../../src/client';
import { ImportFileError, parseImportFile } from './import-file';
import { importRestaurants } from './import-restaurants';

const DEFAULT_FILE = path.join(
  __dirname,
  '..',
  '..',
  'data',
  'restaurants.json',
);
const NAMES = {
  RESTAURANT: ['restaurant', 'restaurants'],
  BRANCH: ['branch', 'branches'],
  REVIEW: ['review', 'reviews'],
};

async function main() {
  const file = path.resolve(process.argv[2] ?? DEFAULT_FILE);
  if (!existsSync(file)) {
    throw new ImportFileError(
      `No data file at ${file}. Copy restaurants.json (shared privately in the team) ` +
        'into packages/database/data/, then run the import again.',
    );
  }
  const data = parseImportFile(JSON.parse(readFileSync(file, 'utf-8')));
  const summary = await importRestaurants(prisma, data);

  console.log(`Import ${summary.runId}: ${summary.status}`);
  for (const [action, byEntity] of Object.entries(summary.counts)) {
    const parts = Object.entries(byEntity)
      .filter(([, n]) => n > 0)
      .map(
        ([entity, n]) =>
          `${n} ${NAMES[entity as keyof typeof NAMES][n === 1 ? 0 : 1]}`,
      );
    if (parts.length)
      console.log(`  ${action.toLowerCase()}: ${parts.join(', ')}`);
  }
  for (const f of summary.failures)
    console.error(`  failed ${f.externalId}: ${f.error}`);
  console.log(
    'Next: refill the AI search vectors with POST /admin/embeddings/branches (needs OPENAI_API_KEY).',
  );
  if (summary.status === 'FAILED') process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(
      error instanceof ImportFileError
        ? `Import not started: ${error.message}`
        : error,
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
