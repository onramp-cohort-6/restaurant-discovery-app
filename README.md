# Tawla (Restaurant Discovery App)

Onramp Cohort 6 — Group 6

## Team

- Andrea Lteif
- Youssef Al Jrab
- Karim Salam

---

## Bootcamp Starter (base template)

A generic full-stack starter for bootcamp projects. Multi-tenant auth scaffolding is wired in; build your features on top.

## What's included

| Layer       | Tech                                                                      |
| ----------- | ------------------------------------------------------------------------- |
| API         | NestJS 11, Zod validation, BullMQ                                         |
| Web         | Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui, SWR            |
| Database    | PostgreSQL 18 via Prisma                                                  |
| Queue       | Redis + BullMQ                                                            |
| Email (dev) | Mailpit                                                                   |
| Files (dev) | RustFS (S3-compatible), via the AWS SDK                                   |
| Build       | Turborepo                                                                 |
| AI guidance | Single [`CLAUDE.md`](CLAUDE.md) for Claude Code, kept current in every PR |

Pre-built: cookie-based magic-link auth, platform roles (`SUPER_ADMIN` / `MEMBER`), BullMQ-backed email sending. The tenant is a restaurant: see [`CLAUDE.md`](CLAUDE.md) and [`docs/schema-logic.md`](docs/schema-logic.md).

## Prerequisites

- [Node.js 24 LTS](https://nodejs.org/) or newer (check with `node -v`)
- [Docker Desktop](https://www.docker.com/), installed **and running**

## Quick start

From the project folder, in any terminal (PowerShell, Git Bash, macOS or Linux):

```bash
npm run setup   # first time only, takes a few minutes
npm run dev
```

- Web: <http://localhost:3000>
- API: <http://localhost:3001>
- Mailpit (catches every email the app sends): <http://localhost:8025>
- RustFS console (uploaded files, sign in with `rustfsadmin` / `rustfsadmin`): <http://localhost:9001>

`npm run setup` checks Node and Docker, creates the `.env` files, installs dependencies, starts Postgres + Redis + Mailpit + RustFS, applies the migrations and seeds sample data. It is safe to re-run. It never overwrites your `.env` files, but adds any variable that `.env.example` gained since.

### Signing in

There are no passwords. Request a link at <http://localhost:3000/login>, then open it from Mailpit. The seed creates these accounts:

| Account                          | Email                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Portal admin (`SUPER_ADMIN`)     | `admin@restaurant-discovery-app.local`                                                                 |
| Diners                           | `member@example.com`, `jad@example.com`, `rita@example.com`, `hadi@example.com`, `yasmine@example.com` |
| Owner of Cedar & Thyme           | `owner.cedar@example.com`                                                                              |
| Manager of Cedar & Thyme Hamra   | `manager.cedar@example.com`                                                                            |
| Owner of Trattoria Sole          | `owner.sole@example.com`                                                                               |
| Manager of Trattoria Sole Verdun | `manager.sole@example.com`                                                                             |

## Everyday commands

| Command                         | What it does                                             |
| ------------------------------- | -------------------------------------------------------- |
| `npm run dev`                   | Run web + api with hot reload (`Ctrl+C` to stop)         |
| `npm run services:init`         | Start Postgres + Redis + Mailpit + RustFS (after reboot) |
| `npm run services:stop`         | Stop them, keeping your data                             |
| `npm run setup`                 | Re-run after pulling changes that touch deps or database |
| `npm run format`                | Format code                                              |
| `npm run lint:fix`              | Auto-fix API lint issues                                 |
| `npm test` / `npm run test:e2e` | Unit tests / API e2e tests (e2e needs the services)      |

## Monorepo layout

| Path                         | Description                                |
| ---------------------------- | ------------------------------------------ |
| `apps/api`                   | NestJS backend                             |
| `apps/web`                   | Next.js frontend                           |
| `packages/database`          | Prisma schema, client, migrations, seeders |
| `packages/contracts`         | Zod schemas shared by api + web            |
| `packages/eslint-config`     | Shared ESLint config                       |
| `packages/typescript-config` | Shared TypeScript configs                  |

## Working with AI assistants

The team works with Claude Code: read [`CLAUDE.md`](CLAUDE.md). It holds the project's scope, the feature status and the conventions every contributor (human or AI) follows in this repo, and every PR keeps it current. The reasons behind the database schema are in [`docs/schema-logic.md`](docs/schema-logic.md).

The shadcn MCP server is pre-configured in `.mcp.json` if you want your AI assistant to add UI components directly.

## Quality gates

There are **no local git hooks**. Quality is checked in CI (`.github/workflows/ci.yml`) on every PR. To run the same checks before pushing:

```bash
npm run lint
npm run check-types
npm test
npm run format:check
npm run build
npm run test:e2e
```

CI also runs the quick start above from a clean checkout.

## Database

The schema lives at [packages/database/prisma/schema.prisma](packages/database/prisma/schema.prisma). After editing it, create a migration:

```bash
npm run db:migrate -- --name add_projects
```

| Command               | What it does                                                            |
| --------------------- | ----------------------------------------------------------------------- |
| `npm run db:migrate`  | Create + apply a migration from your schema changes, update the client  |
| `npm run db:deploy`   | Apply existing migrations, for example after pulling                    |
| `npm run db:role`     | Let the API's restricted role sign in; the commands here run it for you |
| `npm run db:seed`     | Insert the sample data (safe to re-run)                                 |
| `npm run db:import`   | Load the real listings from `packages/database/data/` (safe to re-run)  |
| `npm run db:reset`    | Delete **all** local data, re-apply migrations and seed                 |
| `npm run db:generate` | Regenerate the Prisma client                                            |

## Troubleshooting

When something looks off, run `npm run setup` again first. It fixes most of these.

- **Docker is not running** — start Docker Desktop and wait until it says it is ready.
- **Port already in use** — postgres uses :5433, redis :6380, mailpit :8025/:1025, rustfs :9000/:9001, web :3000, api :3001. Stop the conflicting process.
- **`Can't reach database server`** — the services are not running. `npm run services:init`.
- **`@repo/contracts` types not found** — run `npx tsc -p packages/contracts` once.
- **Prisma client out of date** — `npm run db:generate`.
- **`The API can't connect to the database with APP_DATABASE_URL`, or `Row-level security is off`** — the API signs in with its own restricted role, not as `postgres`. Run `npm run setup`: it adds `APP_DATABASE_URL` to your `.env` files, updates the database and lets the role sign in. `APP_DATABASE_URL` must be the same in `apps/api/.env` and `packages/database/.env`.
- **`Invalid environment variables` on API startup** — run `npm run setup` to add new variables to your `.env`, or compare `apps/api/.env` with `apps/api/.env.example`.
- **`Could not set up bucket` warning on API startup** — RustFS wasn't running when the API started. The API still starts, but uploads and downloads fail until the bucket exists, and it only tries to create it at startup. Run `npm run services:init`, then restart the API (stop `npm run dev` and start it again). The bucket shows up in the console at <http://localhost:9001>.
- **`OPENAI_API_KEY is empty` warning on API startup** — expected without a key: the app runs with AI features turned off. To turn them on, put your own OpenAI key in `apps/api/.env` and restart the API. Never commit it or share it in chat.
- **`Too many requests` when signing in, browsing or using AI search** — rate limits: 3 sign-in links per address and 30 per computer every 15 minutes, 120 browse requests a minute, and 10 AI searches a minute (60 an hour) per account. Wait, or reset the counts: `docker compose exec redis sh -c "redis-cli --scan --pattern 'ratelimit:*' | xargs -r redis-cli del"`.
- **Start over** — `docker compose down -v`, then `npm run setup`. This wipes **all** local data: the database **and every uploaded file** in RustFS. The seed brings the database rows back, but not the files. To stop the services and keep your data, use `npm run services:stop` instead.
- **`extension "vector" is not available`** — your Postgres container still runs the old image without pgvector. Run `docker compose pull`, then `npm run services:init`. Your data is kept.
- **`collation version mismatch` warning, or `template database "template1" has a collation version mismatch`** — your database was created on a different Debian release than the Postgres image now running (the `-trixie` image is Debian 13; if you ran a clean setup while we were on the Debian 12 image, your database is Debian 12). Rebuild the local database: `docker compose down`, then `docker volume rm restaurant-discovery-app_postgres_data`, then `npm run setup`. This deletes your local database (the seed brings it back) and keeps uploaded files.
- **Database is empty after pulling** — older versions of `docker-compose.yml` did not store Postgres data in the named volume. Run `npm run setup`.
