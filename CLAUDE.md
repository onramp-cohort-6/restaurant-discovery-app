# CLAUDE.md

Rules for Claude Code in this repo. The whole team uses Claude Code, so this file is the single source of project conventions. Read it before writing code.

## What this repo is

Tawla, the Restaurant Discovery App: diners across Lebanon browse restaurants, review them and search with AI; owners manage their restaurant, branches and staff; admins moderate. It is built on the bootcamp's Turborepo starter kit.

- **Approved schema and architecture:** https://claude.ai/artifact/AvUueEi7DTWb3s8AU5YJWR (approved by the team on 11 Dec 2026). Don't change the data model without telling the team first.
- **Why the schema looks the way it does:** [`docs/schema-logic.md`](docs/schema-logic.md). Read it before changing the schema, writing a query on tenant data, or answering a question about a table.
- **Work split:** three areas (Discovery, Reviews and AI, Business and admin), as in the team's milestone plan.

## Keeping this file current

This file is the team's shared memory. Every developer updates it in the same PR as the code:

- **Every PR that adds or changes a feature, page, endpoint, job, env var, command, convention or schema** updates this file: its row in "Feature status" (status as it will read after the merge, and PR number), plus any rule or section the change affects.
- **Schema changes also update [`docs/schema-logic.md`](docs/schema-logic.md)** in the same PR: the table, the rule and the reason.
- **Keep entries short:** what exists and where, not how it works. The code holds the details.
- **The code wins:** if this file contradicts the code, fix this file in your PR.
- **Reviewers check it:** a PR that changes behaviour without updating this file isn't done.
- **Claude:** before opening a PR, update the "Feature status" row as it will read once the PR merges (Done if the PR finishes the feature), any section your change touches, and `docs/schema-logic.md` if the schema changed.

## Project scope

**Who uses it**

- **Visitors** browse and filter listings without signing in.
- **Diners** also get AI search, favourites, reviews and For You picks.
- **Owners** run exactly one restaurant and all its branches: settings, branches, staff, replies, analytics and insights.
- **Managers** work on exactly one branch of one restaurant: its hours, photos and details, and replies to its reviews.
- **Admins** (SUPER_ADMIN) handle the claims queue, review moderation, users, restaurants and import logs. They never see owner insights.

**Deferred, if time allows:** owners adding a restaurant that was never imported or seeded; moving reviews to a new owner when a restaurant is sold; revoking a claim.

**Dates:** M0 foundation Dec 11–12, M1 Dec 13–16, M2 Dec 17–20, M3 Dec 21–22 (last feature merge), freeze Dec 23, rehearsal Dec 24, demo Dec 25.

## Feature status

Update your row in every PR, written as it will read once the PR merges: Done if the PR finishes the feature, In progress if part of it is still to come. `main` only sees the row when the PR merges, so a PR never needs a follow-up to mark itself Done. Status: Planned, In progress, Done, Waiting (with the reason) or Descoped.

| Area               | Feature                                                                                        | Owner | Milestone | Status  | PR            |
| ------------------ | ---------------------------------------------------------------------------------------------- | ----- | --------- | ------- | ------------- |
| Foundation         | Team CLAUDE.md                                                                                 | Dev 1 | M0        | Done    | #2            |
| Foundation         | Schema: tenancy cleanup (Organization removed; roles SUPER_ADMIN, MEMBER; `suspendedAt` added) | Dev 1 | M0        | Done    | #3            |
| Foundation         | Schema: catalogue, claims, reviews                                                             | Dev 1 | M0        | Done    | #4            |
| Foundation         | Schema: AI tables (embeddings, summaries, mentions, insights)                                  | Dev 1 | M0        | Done    | #10           |
| Foundation         | Schema: areas by city, optional address, Lebanon-wide catalogue                                | Dev 1 | M1        | Done    | #8            |
| Foundation         | Schema: imports                                                                                | Dev 1 | M1        | Done    | #27           |
| Foundation         | Seed: Beirut areas, cuisines, tags; 2+ claimed restaurants; admin; diners; pending claims      | Dev 1 | M0        | Done    | #4            |
| Foundation         | Tenant scoping: Prisma extension, request and role guards                                      | Dev 2 | M0        | Done    | #13           |
| Foundation         | AI client, embedding queue, `vectorSearch()`                                                   | Dev 3 | M0        | Done    | #21, #36      |
| Foundation         | Docker with pgvector, CI                                                                       | Dev 3 | M0        | Done    | #5            |
| Foundation         | File storage: RustFS, `StorageService`                                                         | Dev 3 | M0        | Done    | #6            |
| Discovery          | Import job (the instructor's listings, kept out of git)                                        | Dev 1 | M1        | Done    | #29           |
| Discovery          | Browse and filter, keyword search, public pages                                                | Dev 1 | M1        | Done    | #11           |
| Discovery          | Branch and restaurant pages                                                                    | Dev 1 | M1        | Done    | #25           |
| Discovery          | Area filter: A to Z, only areas with branches, counts                                          | Dev 1 | M3        | Done    | #30           |
| Discovery          | AI search: page, reasons, follow-ups, daily limit                                              | Dev 1 | M2        | Done    | #41, #44, #46 |
| Discovery          | Sign-up API and favourite cuisines                                                             | Dev 1 | M2        | Done    | #49           |
| Foundation         | Schema: first and last name in place of `User.name`                                            | Dev 1 | M2        | Done    | #50           |
| Discovery          | Sign-up and sign-in pages, cuisine picker                                                      | Dev 1 | M2        | Done    | —             |
| Discovery          | Profile and settings                                                                           | Dev 1 | M2        | Planned | —             |
| Discovery          | Favourites and For You                                                                         | Dev 1 | M3        | Planned | —             |
| Discovery          | Import logs page (admin)                                                                       | Dev 1 | M3        | Planned | —             |
| Reviews and AI     | Write, edit and delete reviews; ratings; scores                                                | Dev 2 | M1        | Done    | #39, #40      |
| Reviews and AI     | Review summaries; AI-picked tags (proposed)                                                    | Dev 2 | M2        | Planned | —             |
| Reviews and AI     | Report and moderation                                                                          | Dev 2 | M2        | Planned | —             |
| Reviews and AI     | Reviews inbox and replies                                                                      | Dev 2 | M2        | Done    | #48           |
| Reviews and AI     | Review analysis, suggested replies, insights                                                   | Dev 2 | M3        | Planned | —             |
| Reviews and AI     | Analytics page and owner dashboard                                                             | Dev 2 | M3        | Planned | —             |
| Business and admin | Claims and the admin claims queue: API and screens                                             | Dev 3 | M1        | Done    | #28, #32, #33 |
| Business and admin | Rate limits: sign-in links, browse and AI search                                               | Dev 3 | M2        | Done    | #22, #47      |
| Business and admin | Owner portal: settings, branches and staff                                                     | Dev 3 | M2        | Done    | #35, #37      |
| Business and admin | Admin restaurants and users: lists, editing, suspend, admin access                             | Dev 3 | M3        | Done    | #42, #43      |
| Business and admin | Row-level security (schema PR 7) and isolation tests                                           | Dev 3 | M3        | Done    | #45           |

## Open questions

Remove an item once it's answered, and record the answer where it belongs in this file.

- **Auth tests:** how the Guide's register, login, refresh and logout tests map onto the kit's magic-link sign-in.
- **Browse filter counts for cuisines and tags (if time allows):** the Area menu shows how many branches each area would return with the other filters, and hides the zeros. Cuisines and tags could do the same: one more query each in `GET /branches`.
- **A separate e2e database:** e2e suites share the dev database, so `npm run db:import` breaks them locally. A test database in Docker would let the two live side by side.
- **Ambiance vs amenities (schema change):** tags mix alternatives (quiet, lively, romantic) with requirements (Wi-Fi, parking, wheelchair access). Browse matches any picked tag today; AI search splits them with a list in the code (`MOOD_TAGS`). A category on `Tag` would let Ambiance match any of and Amenities all of, and would replace that list.

## Stack

- **`apps/api`** — NestJS 11 on port 3001
- **`apps/web`** — Next.js 16 (App Router) + React 19 + Tailwind v4 + shadcn/ui on port 3000
- **`packages/database`** — Prisma 7 + PostgreSQL 18 with pgvector 0.8.7 (image `pgvector/pgvector:0.8.7-pg18-trixie`, pinned; keep the Debian 13 `-trixie` variant to match the OS existing databases were created on), exported as `@repo/db`
- **`packages/contracts`** — Zod schemas shared by api + web, exported as `@repo/contracts`
- **AI** — OpenAI `text-embedding-3-small` for embeddings (`vector(1536)`) and `gpt-6-luna` for everything that reads or writes text. One OpenAI API key per developer and a separate one for the demo, all created by Dev 1 in one project (no team organization, as the instructor advised)
- **Docker services** — Postgres :5433, Redis :6380, Mailpit :8025, RustFS (S3-compatible file storage) :9000, console :9001
- **Name:** the app is called "Tawla": everything users see says Tawla, the email sender (`no-reply@tawla.local`) included. Technical names stay `restaurant-discovery-app`: the package, Docker project, database, bucket, session cookie and seed admin use `restaurant-discovery-app` (`restaurant_discovery_app` where a hyphen isn't allowed). `npm run setup` moves a local setup from the starter kit's old `bootcamp-starter` names.

## Dev workflow

```bash
npm run setup        # first run: .env files, install, docker services, migrate, seed (safe to re-run)
npm run dev          # web :3000, api :3001, mailpit :8025, rustfs console :9001
npm run db:role      # let the API's restricted database role sign in (db:deploy, db:migrate and db:reset run it)
npm run db:import    # load the real listings from packages/database/data/ (safe to re-run)
```

## Seed data

`npm run db:seed` loads sample data (safe to re-run): 15 cuisines (including "Other"), 51 areas (24 Beirut neighbourhoods and 27 towns elsewhere in Lebanon), 21 tags (ambiance and amenities), 9 made-up Beirut restaurants with 11 branches (Cedar & Thyme and Trattoria Sole are claimed, each with an owner and a manager), 5 diners, 25 reviews (one hidden, one deleted), favourites, and two open claims (one PENDING, one NEEDS_INFO). Accounts are listed in the README. Seeded restaurants and branches have `externalSource = 'seed'`.

**Real listings:** the instructor shared real restaurant data from across Lebanon. It is never committed: it lives in the git-ignored `packages/database/data/` folder, is shared privately within the team, and `npm run db:import` loads it from there. CI and fresh clones run on the made-up seed alone.

**The import** (`packages/database/prisma/import/`, run after the seed): 50 restaurants, 83 branches and 369 reviews with `externalSource = 'lebanon-dataset'`. Names, descriptions, phones and map links are real; hours, prices, reviews and the tags of 4 branches are generated samples; addresses, photos and logos are empty. It matches records by `externalId`, so a re-run updates instead of duplicating, and leaves unchanged records alone. It skips a claimed restaurant (`SKIPPED_CLAIMED`), adds and removes only its own `IMPORT` tags and never brings back a removed one, keeps a review's first date, and recalculates `ratingAvg` the way a review write does. Each restaurant is one transaction: one that fails is rolled back and logged `FAILED`, and the run goes on. It never archives: a restaurant or branch removed from the file stays live. Every run is logged in `ImportRun` and `ImportItem`. Afterwards, refill the AI search vectors with `POST /admin/embeddings/branches`. Its rules are unit-tested with Node's test runner (`npm test` in `packages/database`). The e2e suites share the dev database and expect the seed alone, so with the import loaded 19 of them fail locally (CI is unaffected): run them after `npm run db:reset`, then import again.

## Conventions (read before editing)

### Shared contracts — the most important rule

Every request/response shape on the wire is a Zod schema in `packages/contracts/src/<resource>/`. Both the API and the web app import from `@repo/contracts`.

**Never** define a DTO inline in `apps/api` or a request/response type in `apps/web`. If it's on the wire, it lives in contracts. This is the single most-violated rule and the source of most type-drift bugs.

After changing contracts, run `npx tsc -p packages/contracts` to rebuild before downstream type-checking.

### Multi-tenancy

- **The tenant is a `Restaurant`:** one restaurant with all its branches. It exists from the moment it is imported or seeded; `Restaurant.claimedAt` is set when an admin approves an ownership claim.
- **Tenant column: `restaurantId`,** required on every table of restaurant data, set when the row is created and never changed. Copy it from the parent branch or review; composite foreign keys on `(id, restaurantId)` reject a mismatch.
- **Roles:** `User.role` is the platform role (SUPER_ADMIN or MEMBER). The role inside a restaurant is `Membership(userId, restaurantId, role, branchId)`: OWNER (no branch) or MANAGER (exactly one branch). A user holds at most one membership.
- **Public vs private tenant data:** Branch, OpeningHours, BranchPhoto, BranchTag, Review, ReviewReply, ReviewSummary and BranchEmbedding are public; diners read them across restaurants. Membership, ReviewEmbedding, ReviewMention and BranchInsight are private to the restaurant's staff and sit behind row-level security. Admins never read the insight tables.
- **Every owner-portal query and tenant job goes through the tenant client:** `this.prisma.forTenant(membership)` in a service, `forTenant({ restaurantId })` in a job (`src/database/tenant-scope.ts`). It adds `restaurantId` to every where clause, `findUnique` included, sets it on new rows and won't change it. It refuses tables without `restaurantId`, `Claim` and `ImportItem`, nested writes and raw SQL; it doesn't scope `include` or `select`, so never include or select `claims`, `reviewedClaims`, `importItems` or `importRuns` through it (they reach the refused tables, and through `ImportRun` every restaurant's import logs). A transaction that needs raw SQL (a branch row lock, a vector column) runs on `prisma.actingAs({ restaurantId }).$transaction(...)` instead, with `restaurantId` in every `WHERE` by hand.
- **Row-level security:** the API connects as a restricted role (`APP_DATABASE_URL`) that sees `Membership`, `ReviewEmbedding`, `ReviewMention` and `BranchInsight` only while it acts for someone. On plain `PrismaService` they are **empty, without an error**, and so are relations to them (`memberships`, `managers`, `_count`, `some`/`none` filters): a check such as "has this branch a manager?" then passes when it shouldn't. So any query that touches them runs through:
  - `forTenant(scope)`: the restaurant's staff, or a job. For an admin's scope (`adminScope(adminId, restaurantId)`) it acts for the admin.
  - `actingAs({ restaurantId })`: the same without the scoping, for raw SQL.
  - `actingAs({ userId })`: one person. They see their own membership; an admin sees every membership, and never the insight tables. An admin suspended while the request waits for a lock sees none, so a check on memberships first locks the admin and calls `assertActiveAdmin()` (`src/claims/lock-claimant.ts`).
- **Rows the caller can't see** are reached only through three database functions: `has_membership()` (does this person work anywhere?), `clear_branch_insight()` and `clear_review_analysis()` (used by `review-write.ts`). A plain `deleteMany` there deletes nothing. A job over all restaurants loops over them, one `forTenant({ restaurantId })` each.
- **A new private table** needs its own policy, in a hand-written migration, and a place in `PrismaService.onModuleInit()` and `test/row-level-security.e2e-spec.ts`. Other new tables need nothing: the role gets access to them by default.
- **The tenant client also refuses writes the staff may not make:** deleting a branch (archive it) or the restaurant, changing a review, moving a reply to another review and, for a manager, changing `Membership`. The list is `accessTo()` in the same file.
- **Managers** read and write only their own branch (`Membership.branchId`). `forTenant(membership)` narrows a manager's queries to it, so another branch's row answers 404.
- **Staff routes:** `@TenantRoles('OWNER')` or `@TenantRoles('OWNER', 'MANAGER')`, and `@CurrentMembership()` for the caller's restaurant, role and branch. The `AuthGuard` loads the membership on every request; diners and admins have none and get a 403. `GET /auth/me` returns it as `membership` (`restaurantId`, `restaurantName`, `role`; null for diners and admins), so the web app reads it from `useUser().user.membership`.
- **Vector search** only through `vectorSearch()`, always with a scope: public (branch embeddings) or one restaurant (review embeddings). It also filters on `model = 'text-embedding-3-small'`, written into the SQL as a constant (not a parameter): the HNSW indexes cover that model only, and Postgres uses them only when it can see the value.
- **Vector columns** (`embedding`) are `Unsupported` in Prisma, so the client can't create those rows or read the column: embedding jobs and `vectorSearch()` use raw SQL (`$executeRaw`, `$queryRaw`).
- **BullMQ jobs** carry `restaurantId` (and `branchId` where relevant) and query through `forTenant()`, or `actingAs({ restaurantId })` with `restaurantId` in every `WHERE` where they need raw SQL.

Cross-tenant leakage is the #1 security bug in multi-tenant apps.

### Data rules that are easy to get wrong

- **Reviews are read through the `VisibleReview` view** (not deleted, not hidden): pages, averages, summaries, search and embeddings. Two exceptions: My reviews, where authors still see their own hidden reviews, and the staff's inbox, where the tenant client can't read the view, so the query repeats its two conditions (`inInbox` in `portal-reviews.service.ts`).
- **Every review write locks the branch row first** (`SELECT … FROM "Branch" WHERE id = $1 FOR UPDATE`), before any other change in its transaction. The embed job and the nightly insight job rely on it: with the lock taken last, a job could save output built from the old review between the two, or deadlock with it. The lock, the deletes below and the rating are shared functions in `review-write.ts` (`apps/api/src/reviews/`): hiding and unhiding use them too.
- **Lock a restaurant row with `FOR NO KEY UPDATE`, never `FOR UPDATE`,** which also blocks the foreign-key check of every new row for that restaurant. Anything that inserts one while it holds the branch, such as a new review, would deadlock with it.
- **Editing, hiding, deleting or unhiding a review** (not an edit that changes nothing) deletes, in the same transaction, the branch's `ReviewSummary`, its `BranchEmbedding` (built from the summary) and its `BranchInsight` for the month the review was posted (an insight can quote a review; the month is Beirut's, from `beirutMonthStart()`, and the insight job must use it for `periodStart` too). An edit also deletes that review's `ReviewMention` and `ReviewEmbedding` rows. After the commit (Redis can't join the transaction), queue the summary job and `queueBranch`, plus analyse-review for an edited review in a claimed restaurant; if queuing fails, the branch shows no summary until the next review change, never a stale one. The summary job writes only if the `sourceHash` of the branch's visible reviews (each review's `id` and `updatedAt`) still matches the one it started from. Readers of `ReviewMention` and `ReviewEmbedding` join `VisibleReview`.
- **The nightly insight job** rebuilds the current month and any earlier month with mentions of visible reviews but no `BranchInsight`. It calls the LLM outside any transaction, then writes in a short one that locks the branch row (`FOR UPDATE`, the lock every review write takes first) and skips the write if the month's visible mention IDs changed since it started.
- **`Branch.ratingAvg` and `ratingCount`** are recalculated in SQL from `VisibleReview`, in the same transaction as every review write, never by adding or subtracting. `ratingAvg` is rounded to 1 decimal place.
- **Opening hours:** `dayOfWeek` 0 = Sunday (JavaScript's `getDay()`); `opensAt` and `closesAt` are minutes after midnight in `Asia/Beirut`; `closesAt` above 1440 means closing after midnight. Get the day and minute in Beirut from `beirutClock()` (`apps/api/src/branches/`), never from the server's clock. "Open now" checks today's rows and yesterday's rows that run past midnight.
- **Browse and keyword search** (`GET /branches`, public) is one raw SQL query in `branch-search.query.ts`: the filters, "open now" and `pg_trgm` keyword matching (substring with `ILIKE`, typos with `<%` at a 0.45 threshold set per transaction). Filter lists come from `GET /catalogue/options`. `areaCounts` in the response counts branches per area with every filter except area and city; the Area menu hides areas with none, unless one is picked.
- **Branch and restaurant pages** (`GET /branches/:id`, `GET /restaurants/:id`, public) answer 404 for an archived branch, and for a restaurant with no branch left. Their "open now" comes from `openUntil()` in `open-until.ts`, the TypeScript twin of the SQL in `branch-search.query.ts`: change both together. A branch with no hours shows no open status: `openUntil` is null then, but that means unknown, not closed (`hasHours` on the restaurant page's locations and on browse cards).
- **A branch's reviews** (`GET /branches/:id/reviews?sort=&page=`, public) come from `branch-reviews.query.ts`, read through `VisibleReview`: a page of reviews, the star counts and each diner's review count. Authors show as first name and initial ("Maya M.").
- **No coordinates:** a branch has `mapUrl`; "near X" means the branch's `Area`. An area is a Beirut neighbourhood or a town, and `Area.city` groups them, so "in Beirut" means `city = 'Beirut'`. `Branch.address` is optional: imported listings have only a map link.
- **Who may review** (`apps/api/src/reviews/`): one review per diner per branch every 7 days. Hidden and deleted ones count, or deleting a review and posting it again would get round the limit, and round a moderator. Owners and managers can't write, edit or delete a review of their own restaurant, and admins don't write reviews. An author can delete a hidden review but not edit it. Diners write across restaurants, so this runs on `actingAs({ userId })`: every write has `restaurantId` in its `WHERE`, and reviews are read by the diner's own `userId`.
- **Review body:** required, at most 2,000 characters, checked in the Zod contract.
- **Scores:** `GET /branches/:id` returns the Food, Service, Value and Quiet averages (`branch-scores.query.ts`), each with its count, or `null` below 5 ratings.
- **AI output** (summaries, mentions, insights, embeddings) is written by background jobs and stored; pages never call the LLM, apart from AI search, which runs when a diner submits a sentence. Suggested replies are drafted on click, never stored and never posted automatically.

### NestJS (`apps/api`)

- One folder per feature: `src/<feature>/<feature>.{controller,service,module}.ts`. Register the module in `app.module.ts`.
- Validate every request body / query with `ZodValidationPipe` from `src/common/pipes/`. Schemas come from `@repo/contracts`. Pass it to the parameter (`@Body(new ZodValidationPipe(schema))`), not `@UsePipes`, which would also run it on `@CurrentUser()` and route params.
- **Null bytes:** Postgres text can't hold one, so a query with one fails with a 500. The global `NoNullBytePipe` (`src/common/pipes/`) answers 400 for any route param with one; a free-text query or body field refuses it in its Zod contract, with `noNullByte` (see Contracts below).
- Database access only through `PrismaService` (extends `PrismaClient`, in `src/database/`). Never `new PrismaClient()` outside `packages/database`, and never `prisma` from `@repo/db` in `apps/api/src/`: it is the owner's connection, which skips row-level security (ESLint refuses it). The API won't start if row-level security doesn't apply to its connection.
- Routes are protected by default (global `AuthGuard`, which also turns away a suspended account and ends the session it used). Use `@Public()` for what visitors can reach (browse, branch and restaurant pages, keyword search), `@Roles(...)` to restrict by platform role, `@TenantRoles(...)` by role in the restaurant, `@CurrentUser()` and `@CurrentMembership()` to get the calling user and their membership.
- Sign-up (`POST /auth/sign-up`, public) creates an unconfirmed MEMBER and emails a sign-in link; opening the link confirms the account. It answers the same for every email, so it never shows who has an account: a confirmed account is left alone and gets a normal link, an unconfirmed one takes the new name, a suspended one gets nothing. Emails never carry the user's name: anyone can sign up with someone else's address and a name that reads as a message.
- A person's name is `firstName` and `lastName` on `User`; the API sends the joined `name` where a screen only shows it. Use the helpers in `src/common/person-name.ts`: `fullName()`, `personNameSelect` and `nameContains()` (search). Never split a full name.
- The signed-in user's own account is under `/account` (`src/account/`). `PUT /account/cuisines` replaces their 3 favourite cuisines, never "Other". Picking them is optional: `needsCuisines` in `GET /auth/me` is true for a diner with none (always false for staff and admins), so nothing may assume a diner has any.
- Cookie-based sessions (`restaurant_discovery_app_session`, `HttpOnly`, 7-day TTL). Magic-link auth only — no passwords. Suspending an account must also call `SessionService.deleteAllUserSessions()`; `AdminUsersService` does both. A session counts only while its row is in the database (Redis is a cache), and `createSession()` locks the account and refuses a suspended one, so a request or sign-in that races a suspension can't outlive it.
- Async work goes through BullMQ. See `src/mail/` for the canonical pattern: constants → module → service → processor.
- Files go through `StorageService.upload(target, buffer)` (`src/storage/`; import `StorageModule`), the only way to write to the bucket. It checks the file's real type (from its bytes, not the browser's `mimetype`) and size against `UPLOAD_LIMITS` in `@repo/contracts`, then builds the key on the server from the owner's IDs: `claims/<claimId>/documents/<uuid>`, `restaurants/<restaurantId>/branches/<branchId>/photos/<uuid>`, `restaurants/<restaurantId>/logo/<uuid>`. Never build a key from the uploader's filename. Save the returned `key`, `contentType` and `size` on the row (`ClaimDocument.path`, `BranchPhoto.path`, `Restaurant.logoPath`), never a URL, and hand out a fresh presigned link with `getDownloadUrl()` only to a caller allowed to see the file. A new kind of upload adds an entry to `UPLOAD_LIMITS` and a key layout in `object-key.ts`. Local storage is RustFS; config is the `S3_*` env vars.
- OpenAI is called only through `AiService` (`src/ai/`; import `AiModule`). `embed(texts)` returns one 1,536-number vector per text. `extract({ name, schema, instructions, input })` reads structured data out of a text and checks it against the Zod schema (every field required; user text goes in `input`, never in `instructions`). Their defaults (15 s per attempt, 2 retries) suit queued jobs; pass `{ timeoutMs, maxRetries }` when someone is waiting. A 503 is worth retrying; on `AiRequestRejectedException` a job throws BullMQ's `UnrecoverableError` instead. `OPENAI_API_KEY` is optional: when it's empty the app runs with AI turned off, so check `isEnabled` before queuing AI work or showing an AI feature. Tests mock the `OPENAI_CLIENT` provider; CI never calls OpenAI and has no key. Never log prompts, texts or the SDK's error messages (they can quote the key).
- Branch vectors (`src/embeddings/`; import `EmbeddingsModule`): after any committed change to what a branch's public page shows, call `EmbeddingsService.queueBranch(branchId, restaurantId)`; after a change to a restaurant's name, description or cuisine, call `queueRestaurant(restaurantId)`, which queues all its live branches. The summary job calls `queueBranch` after it writes a summary. The `embed-branch` job builds the page text with `buildBranchDocument()` (public fields only, no opening hours), skips OpenAI when its hash is unchanged, and deletes the vector of an archived branch only once the branch row lock shows it still archived or gone (restored meanwhile: it keeps the vector and queues the branch again). It saves under the branch row lock only if the text still matches, otherwise it queues the branch again. Admins refill every vector with `POST /admin/embeddings/branches`, e.g. after an import or a change to `buildBranchDocument()`: it queues every live branch and every archived one that still has a vector, and deletes nothing itself.
- `VectorSearchService.search(scope, vector, { limit, ids })` is `vectorSearch()`: scope `{ kind: 'public' }` ranks branches, `{ kind: 'restaurant', restaurantId }` ranks that restaurant's visible reviews. `ids` limits the ranking to candidates, such as the branches AI search's SQL filters matched. Embed the query with `AiService.embed()` first, with a short timeout when someone is waiting.
- AI search (`src/ai-search/`): `POST /ai-search` for any signed-in account. One `extract()` call turns the sentence into browse filters (only slugs that exist), SQL finds the branches that match, and `VectorSearchService` ranks them and keeps 5. Of the tags, any mood asked for is enough (`MOOD_TAGS`: quiet, cozy, romantic, lively), but a branch must have every other one (parking, Wi-Fi); a new tag counts as a need unless it's added to `MOOD_TAGS`. If nothing matches, it leaves out one filter and says which in `relaxed`; `filters` is what the diner asked for, `applied` what the results match. A second `extract()` call writes one reason per result from its public page text (`ai-search-reasons.ts`); if that fails, the results come without reasons. The browser keeps the state: a follow-up ("make it cheaper") sends `filters` and `refinement`, a removed filter sends `filters` alone and skips the reading step. The AI is never offered the "Other" cuisine for a new search. 30 searches a day per user, follow-ups and filter changes included (Beirut time, counted in Redis; `GET /ai-search/quota` reads what is left), admins unlimited; a failed search isn't counted, and if Redis is down it answers 503, because each search costs money.
- Claims (`src/claims/`): diners use `/claims`, admins `/admin/claims`. Claim documents are only downloadable through the admin `download-url` route. Anything that changes `Restaurant.claimedAt` or adds an open claim must lock the restaurant row first, then the claimant (`lockClaimant()`), as `approve` and `create` do. Approval queues a `backfill-reviews` job on the `claims` queue, a stub until review analysis exists. Every decision (approve, reject, request-info) and every upload of more documents carries the claim's `updatedAt` as the caller saw it, and is refused with a 409 ("This claim changed since you opened it…") if the claim changed since: the check is part of the conditional update, inside the approval's transaction after both locks. The screens show the message and reload the claim.
- Owner portal (`src/portal/`): `/portal` (the shell), `/portal/areas`, `/portal/restaurant` (and `/logo`), `/portal/branches` (and `/:id`, `/:id/archive`, `/:id/restore`, `/:id/photos`), `/portal/staff` (and `/:id`, a membership; owner only), `/portal/reviews` (and `/:id/reply`, a review's reply). Every query goes through `forTenant(membership)`, except those that lock the restaurant row (archiving, the logo, adding or moving a manager), which run on `PrismaService` (`actingAs()` where they touch `Membership`) with `restaurantId` in every where clause. Lock the restaurant row, and the person (`lockClaimant()`), with `FOR NO KEY UPDATE`, not `FOR UPDATE`: the foreign-key checks of a branch save or a review write take `FOR KEY SHARE` on them while holding the branch row, so `FOR UPDATE` deadlocks with them. Rules: an archived branch is read-only until restored; a save carries the `version` the editor loaded (a hash of the details, hours and active tags, `branch-version.ts`) and is refused with a 409 if it changed, so it can't undo someone else's change, and the editor then shows the latest version; the last open branch, and a branch with a manager, can't be archived; a removed tag is set `active = false`, and a tag the staff add or pick again gets source OWNER; opening hours are checked in the contract (`openingHoursProblem()`: closing after opening, at most 24 hours, 3 periods a day, no overlaps, past midnight included); a branch holds at most 12 photos. Every committed branch change calls `queueBranch()`; a change to the restaurant's name, description or cuisine calls `queueRestaurant()`. A queue or file delete that fails after the commit is logged, not thrown (`after-commit.ts`). Staff: a manager is an existing account added by email, never invited; an account with a membership at any restaurant or an open claim, an admin and a suspended account are refused, and the owner's membership can't change there. Reviews inbox: the reviews diners can see, on open branches (any other answers 404), with one public reply each, from the owner or the branch's manager, never an admin. Whoever edits a reply signs it. An edit or a delete sends the reply's `updatedAt` as the caller saw it: a 409 if it changed since. A reply changes no rating and no search text, so nothing is queued. `inboxTab('NEEDS_REPLY')` defines "waiting for a reply": use it wherever that is counted. Anything that gives someone a membership or a manager a branch must lock the restaurant row first, then the person (`lockClaimant()`), as archiving, claims and the staff page rely on both locks.
- Admin panel (`src/admin/`): `GET /admin/restaurants` and `GET /admin/users` are searchable, paged lists; `POST /admin/users/:id/suspend`, `POST /admin/users/:id/reinstate` and `PUT /admin/users/:id/role` change an account. Rules: admins can't change their own account, but can suspend or demote another admin. Every change locks both accounts (`lockClaimant()`, in ID order) and checks again that the caller is still an active admin, so an active admin always remains. The role route only gives or removes admin access: owners come from approved claims, managers from the owner's staff page. Someone with a membership or an open claim, or a suspended account, can't become an admin. Admins edit any restaurant, claimed or not, under `/admin/restaurants/:id` (settings, `/logo`, `/branches/:branchId`, `/archive`, `/restore`, `/photos`; `/admin/areas` lists the areas): the routes call the owner portal's services with `adminScope(adminId, restaurantId)` (`portal/editor-scope.ts`) in place of a membership, so the portal's rules apply and a branch of another restaurant answers 404. A tag an admin adds or picks again gets source ADMIN. Adding branches and managing staff stay with the owner. `overwrittenByImport` on the restaurant means the next import replaces the edits: it was imported and isn't claimed. Suspending an owner leaves the restaurant claimed and public, and its managers keep working. These queries run on `actingAs({ userId: adminId })` across restaurants; the insight tables are always empty there.
- Rate limits (`src/rate-limit/`): mark a route or controller `@RateLimit('browse')`, `@RateLimit('magic-link')`, `@RateLimit('sign-up')` or `@RateLimit('ai-search')`; the global `RateLimitGuard` counts in Redis, shared by every API instance, and answers 429 with `Retry-After`. `browse`: 120 requests a minute per IP, shared by `/branches`, `/restaurants` and `/catalogue` (put it on any new public read controller). `magic-link`: 3 requests per email address and 30 per IP every 15 minutes (loose per IP: a demo room or a mobile carrier puts many people behind one IP). `sign-up`: the same limits, counted apart, so trying to sign in first doesn't use up a sign-up; only valid forms count towards the email's 3. `ai-search`: 10 searches a minute and 60 an hour per signed-in user, admins included, on top of the daily limit; it also counts failed searches, which the daily limit gives back. Limits per user need `RateLimitModule` imported after `AuthModule` in `AppModule`, so `AuthGuard` has set the user. Policies live in `rate-limit.constants.ts`. Limits are off when `NODE_ENV=test` (Jest sets it), so e2e suites never get a 429; `test/rate-limit.e2e-spec.ts` turns them on. Rules run in order and stop at the first refusal, so a request refused by IP doesn't spend the email address's allowance; only valid addresses are counted. If Redis is down or stops replying, requests go through (no command queue, one retry, a 500 ms command timeout; a timeout resets the connection, and unanswered commands are never resent, so they can't pile up or count twice). An outage is logged once, and any other failure at most once a minute per message. Behind a proxy, Express needs `trust proxy` set, or every visitor shares the proxy's IP.
- `DevelopmentOnlyGuard` (`src/common/guards/`) makes a route answer 404 in production; use it for demo and debug endpoints.
- Errors: throw NestJS exceptions (`NotFoundException`, `UnauthorizedException`, `BadRequestException`). Don't return error envelopes.
- Environment variables are validated at startup in `src/config/env.ts`. Add new ones there, in `env.d.ts`, in `.env.example`, and in `turbo.json`. Two database URLs: `DATABASE_URL` is the owner (migrations, seed, import, e2e data; `packages/database/.env` only), `APP_DATABASE_URL` the API's restricted role (in both `.env` files, the same value).
- Tests: `*.spec.ts` next to the code (mock `PrismaService`), `test/*.e2e-spec.ts` for e2e. CI runs both. E2E files run one at a time (`maxWorkers: 1`), because they share the seeded database: a suite that creates rows must delete them in `afterAll`. They create and check their data with `prisma` from `@repo/db` (the owner), because the API's own client would hide private rows. Every business rule gets a unit test.
- Logging: every service uses NestJS's `Logger` (`private readonly logger = new Logger(MyService.name)`). **Never `console.log` in `apps/api/src/`.** `console.*` is fine in CLI scripts under `packages/database/prisma/seeders/` because they're one-shot scripts, not the running server.

### Next.js (`apps/web`)

- Default to server components. Add `'use client'` only when you need state, effects, hooks, or browser APIs.
- Protected routes are every route outside `publicRoutes` in `proxy.ts`, which sends visitors to sign in. They live in four groups, plus `app/welcome/`: `app/(authenticated)/` (the dashboard and settings, with the starter sidebar), `app/(account)/` (signed-in diner pages, with the diner header), `app/(admin)/` (the admin panel) and `app/(portal)/` (the owner portal). Public pages (browse, branch and restaurant pages, sign-up, sign-in) must stay reachable when signed out.
- **Signing in and up:** `/login` and `/sign-up` share `AuthShell` (`components/auth/`, design Option A without its password, Google and Apple parts) and send a signed-in user to `/search`. `/auth/verify` opens an emailed link, also while signed in to another account: it then switches accounts. Everyone lands on `/search`, except a diner with no favourite cuisines, who first gets `/welcome` to pick 3 (`CuisinePicker` in `components/account/`) or skip. A skip is remembered per browser (`lib/cuisines-skipped.ts`). A new signed-out page also goes in `AUTH_ROUTES` in `hooks/use-auth.ts`, or `useUser()` sends its visitors to `/login`.
- **The diner site** lives in `app/(public)/` with its own header (`components/discover/`): `/search`, `/branches/[id]` and `/restaurants/[id]`. A new public path goes in `publicRoutes` in `proxy.ts`; `/` redirects to `/search` until the Home page lands. Its colours and display font follow design Option A: `cream`, `ink`, `terracotta`, `olive`, `star`, `font-display` in `globals.css`.
- **The branch and restaurant pages follow design Option A** (screens 3 and 4, and the "Unclaimed listing" state), except that an unclaimed branch also links to its restaurant page: imported listings are all unclaimed. Parts that wait on other features are marked in the code where they go: Save on the branch page and the location cards (Favourites, Dev 1, M3), and Report on each review (Dev 2, M2). The restaurant's reply shows under its review (`ReviewReplyBox` in `components/reviews/`, also used by My reviews and the portal).
- **Signed-in diner pages** live in `app/(account)/`, with the diner header but outside `publicRoutes`, so `proxy.ts` sends visitors to sign in: `/claim/[restaurantId]` (the claim form, linked from unclaimed branch and restaurant pages by `ClaimLink`), `/claims` (each claim's status and timeline; "more proof needed" uploads more documents there) `/my-reviews` (the diner's own reviews, to edit or delete) and `/ai-search` (AI search). Components are in `components/claims/`, `components/reviews/` and `components/discover/`. Admins, owners and managers can't claim, so the form shows them a notice instead (as it does for an open claim or a claimed restaurant) and `ClaimLink` is hidden from them. The design's role, business email and ambiance fields aren't in the claim API, so the form leaves them out.
- **The admin panel** lives in `app/(admin)/admin/` with its own dark sidebar (`components/admin/admin-shell.tsx`), which shows a notice to anyone who isn't SUPER_ADMIN. `/admin/claims` is the claims queue, `/admin/restaurants` lists restaurants with their owner, `/admin/restaurants/[id]` (and `/branches/[branchId]`) edits one, and `/admin/users` lists accounts, to suspend, reinstate, or give admin access. The editor pages reuse the portal's components (`components/portal/`), which read their API paths and links from `useEditor()` (`editor-context.tsx`): in those components never hardcode a `/portal/...` path, and use `useCanEditAll()` rather than the membership's role. The restaurant settings form sends only the changed fields, so an owner and an admin don't undo each other's edits; the design's other admin pages are listed as "Soon" until they land: move yours from `COMING` to `PAGES` there. A list page uses `components/admin/admin-ui.tsx` (heading, search box, table, pager).
- **The owner portal** lives in `app/(portal)/portal/` with its own light sidebar (`components/portal/portal-shell.tsx`), which shows a notice to anyone without a membership; the account menu links it for staff (`user.membership` from `/auth/me`). Pages: `/portal/settings` (owner only), `/portal/branches`, `/portal/branches/new` (owner only), `/portal/branches/[id]` (details, hours, tags, photos, archive), `/portal/reviews` (the inbox: post, edit and delete replies; an owner can pick one branch) and `/portal/staff` (owner only: add a manager by email, move, remove). Change replies only through `useReplyActions()` (`hooks/use-portal-reviews.ts`), which reloads the inbox and the sidebar's count. `BranchForm` saves details, hours and tags in one request; photos and the logo save as soon as they change. The dashboard and analytics show as "Soon" (`COMING` in the shell) until they land. Photos and logos come as presigned links, shown with a plain `<img>`.
- **Reviews** (`components/reviews/`) follow design Option A. `/branches/[id]/review` writes a review, or edits the one from the last 7 days; it sits under `/branches`, so it's public in `proxy.ts` and asks visitors to sign in itself. The branch page shows `WriteReviewLink` (hidden from admins and from the restaurant's own staff) and `WhatDinersSay` (the scores; the summary joins them in M2). `/my-reviews` hides Edit and Delete on a review of the user's own restaurant (`branch.restaurantId`). Change reviews only through `useReviewActions()` (`hooks/use-reviews.ts`), which reloads every place that shows them.
- **The AI search page** (`/ai-search`, `ai-search-view.tsx`) follows design Option A screens 1 and 2 with their loading and relaxed states. Each step of a search is a URL (`lib/ai-search-url.ts`), cached by `useAiSearch()` and never revalidated, because every request counts towards the daily limit: Back and Undo are free, a reload isn't. Undo uses the remembered previous step, not the browser's history. `rememberSearch()` takes the owner of an AI search, so "Back to results" never opens it for another account. A follow-up starts from `applied`, a chip change from `filters`. `/search` shows the same `AskBox` to signed-in users. The heart button waits on Favourites.
- **Browse filters live in the URL** (`/search?cuisine=italian&openNow=true`), read and written by `lib/search-filters.ts` with the contract's schema.
- Data fetching = SWR hooks under `hooks/`, one per resource. Type with `@repo/contracts` types. A hook for one account's private data (claims, the owner portal) adds its path to `PRIVATE_PATHS` in `lib/private-keys.ts` (or a pattern to `PRIVATE_PATTERNS`, for private data under a public path such as a branch's review eligibility): signing out, or another account signing in, clears those keys and keeps public data on screen. A private hook with `keepPreviousData` also needs the user ID in its SWR key and in its component's `key`, as in `useMyReviews`: clearing a key doesn't clear the data the hook keeps.
- API calls go through `lib/api.ts`. Errors become `ApiError` instances — catch in submit handlers and toast.
- Forms = `react-hook-form` + `zodResolver(<schema from contracts>)`. See `components/auth/sign-in-form.tsx`. For a failed request, toast `errorMessage(error)` from `lib/api.ts`.
- UI primitives live in `components/ui/` and come from shadcn. **Don't hand-edit them.** Use `npx shadcn@latest add <component>` or the shadcn MCP server (configured in `.mcp.json`).
- To pick one value on a diner page, use `PickMenu` (`components/discover/`), not shadcn's `Select`: `Select` locks the page's scroll while it's open.
- Tailwind v4. Use the design tokens (`primary-base`, `primary-100`, `gray-*`, `error`) defined in `globals.css`.
- Error / loading UX: `app/loading.tsx`, `app/error.tsx`, `app/not-found.tsx` provide global defaults. Add route-scoped versions under any segment when a specific area needs different treatment.
- Don't leave `console.log` in committed code. Use `console.error` for unexpected failures you want surfaced (the `app/error.tsx` boundary already does this); for everything else, surface to the user via `toast`.

### Prisma (`packages/database`)

- Two schemas: `public` for user-facing models, `private` for sensitive data (`Session`, `MagicLink`, `Claim`, `ClaimDocument`). Every model declares `@@schema(...)`.
- UUID primary keys (`@id @default(uuid())`), `createdAt`/`updatedAt` on every mutable model.
- Index every FK with `@@index([fkField])`, unless the field is already `@unique`. On tenant tables, indexes for owner-portal queries and tenant jobs start with `restaurantId`. Two kinds start with `branchId` on purpose: the `[branchId, restaurantId]` indexes behind the composite foreign keys, and indexes for public branch pages such as `Review [branchId, createdAt]`.
- Cascade for owned children, `SetNull` for soft refs (author columns such as `Review.userId` are `SetNull`).
- Create migrations with `npm run db:migrate -- --name <change>` (also regenerates the client). Don't hand-edit the SQL Prisma generates.
- **The one exception:** what Prisma can't express — pgvector, HNSW and `pg_trgm` indexes, the `VisibleReview` view, partial unique indexes, CHECK constraints, row-level security, data steps such as converting old values, and running a migration in one transaction — goes in a migration created with `npm run db:migrate -- --create-only --name <change>`, with the SQL added by hand and flagged in the PR description.
- **Hand-written constraints survive later migrations:** Prisma ignores partial indexes, CHECKs and views when it generates a migration, so it won't drop them. A plain index it can't declare (such as HNSW) is different: Prisma drops it in the next migration, which is why the HNSW indexes are partial (`WHERE model = ...`). Check each new migration anyway. **Dropping a column is the exception:** Postgres silently deletes any CHECK or partial index that mentions it, including that CHECK's rules on other columns, so recreate them in the same migration.
- **Changing `Review`'s columns means recreating `VisibleReview`:** the view is `SELECT *` from `Review`, but Postgres fixes its column list when the view is created. An added column doesn't appear in it, and dropping a column or changing its type fails. So create such a migration with `--create-only` and wrap Prisma's change like this, in one transaction so a failure leaves the view in place (flagged in the PR):
  ```sql
  BEGIN;
  DROP VIEW "VisibleReview";
  -- Prisma's change to "Review" goes here
  CREATE VIEW "VisibleReview" AS SELECT * FROM "Review" WHERE "deletedAt" IS NULL AND "hiddenAt" IS NULL;
  COMMIT;
  ```
- **Schema changes go through the schema owner (Dev 1).** After the M0 schema PRs, no feature branch adds a migration without telling the team first. The reasons behind each table are in [`docs/schema-logic.md`](docs/schema-logic.md).
- Migrations and `prisma generate` are interactive — when scripting, always pass `--name <name>` explicitly to avoid hangs.

### Contracts (`packages/contracts`)

- One schema per file. Filename matches purpose: `<resource>-create.request.ts`, `<resource>-list.response.ts`, `<resource>.response.ts`.
- Export both the schema and the inferred type:
  ```ts
  export const fooSchema = z.object({ ... });
  export type Foo = z.infer<typeof fooSchema>;
  ```
- Update both the folder `index.ts` and `packages/contracts/src/index.ts` after adding a file.
- No business logic (`.refine()` with DB lookups, etc.) — shape only.
- Free text ends with `.refine(noNullByte, NO_NULL_BYTE)` (`src/common/`): Postgres can't store a null byte, so without this check the request answers 500 instead of 400.

## Git and pull requests

- Branch from `main`; never push to `main` directly.
- PR titles follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`). PRs are squash-merged, so the title becomes the commit on `main`.
- Every PR needs green CI and one teammate's approval. Reviews rotate: Dev 1 reviews Dev 2, Dev 2 reviews Dev 3, Dev 3 reviews Dev 1.
- The author merges their own PR once it's approved and CI is green. The reviewer approves but doesn't merge.
- "Done" means: works end to end on seeded data, its endpoints are in `packages/contracts`, and the PR is approved.

## Quality gates

There are **no local git hooks**. CI runs on every PR (`.github/workflows/ci.yml`):

```bash
npm run lint
npm run check-types
npm test
npm run format:check
npm run build
npm run test:e2e     # needs npm run services:init
```

Run those commands locally before pushing if you want a pre-flight check.

## Things NOT to do

- Don't commit `.env` files or secrets.
- Don't commit the instructor's restaurant data, or values copied from it: it is real. Keep it in `packages/database/data/` (git-ignored).
- Don't add Husky / lint-staged / pre-commit hooks. Quality gates live in CI.
- Don't define DTOs in `apps/api` or `apps/web` — put them in `packages/contracts`.
- Don't access Prisma directly from controllers — go through a service that uses `PrismaService`.
- Don't run an owner-portal query or a tenant job outside `prisma.forTenant()` (or, for raw SQL, without `restaurantId` in the `WHERE`).
- Don't query `Membership` or the insight tables on plain `PrismaService`, also not through a relation: use `forTenant()` or `actingAs()`.
- Don't query embeddings except through `vectorSearch()`.
- Don't call the LLM during a page request. AI search and suggested replies are the exceptions: the user asks for them and waits.
- Don't hand-edit files under `apps/web/components/ui/`.
- Don't hand-edit the SQL Prisma generates (hand-written SQL only for the exception above).
- Don't run `prisma migrate dev` without `--name` in scripts — it prompts and will hang.
