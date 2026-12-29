// npm run db:role: lets the API's restricted role sign in, with the password in
// APP_DATABASE_URL. The migration creates the role without one, so that no
// password is ever committed in SQL. Runs after db:deploy, db:migrate and
// db:reset; safe to re-run.
import 'dotenv/config';
import { Client, escapeIdentifier, escapeLiteral } from 'pg';

const ROLE = 'restaurant_discovery_app_api';

async function main() {
  const { DATABASE_URL, APP_DATABASE_URL } = process.env;
  if (!DATABASE_URL || !APP_DATABASE_URL) {
    throw new Error(
      'DATABASE_URL and APP_DATABASE_URL must both be set in packages/database/.env. Run `npm run setup` to add what is missing.',
    );
  }
  const { username, password } = new URL(APP_DATABASE_URL);
  if (decodeURIComponent(username) !== ROLE || !password) {
    throw new Error(
      `APP_DATABASE_URL must sign in as ${ROLE}, with a password.`,
    );
  }

  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_roles WHERE rolname = $1',
      [ROLE],
    );
    if (!rowCount) {
      throw new Error(
        `The role ${ROLE} doesn't exist yet: run \`npm run db:deploy\`.`,
      );
    }
    // ALTER ROLE takes no query parameters
    await client.query(
      `ALTER ROLE ${escapeIdentifier(ROLE)} LOGIN PASSWORD ${escapeLiteral(decodeURIComponent(password))}`,
    );
  } finally {
    await client.end();
  }
  console.log(`The API can sign in to the database as ${ROLE}.`);
}

main().catch((error: unknown) => {
  // Only the message: the error object can hold the statement, password included
  console.error(error instanceof Error ? error.message : 'db:role failed');
  process.exitCode = 1;
});
