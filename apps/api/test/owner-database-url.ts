import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

// `prisma` from @repo/db connects as the database's owner, which the API's own
// .env doesn't have. The tests use it for their data and to check what is
// really stored, so it is read from packages/database/.env.
const file = resolve(__dirname, '../../../packages/database/.env');
if (!process.env.DATABASE_URL && existsSync(file)) {
  process.env.DATABASE_URL = parseEnv(readFileSync(file, 'utf8')).DATABASE_URL;
}
