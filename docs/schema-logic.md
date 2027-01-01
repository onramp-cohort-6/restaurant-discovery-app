# Schema logic: why the tables look the way they do

A plain-language companion to the schema doc (https://claude.ai/artifact/AvUueEi7DTWb3s8AU5YJWR). Every PR that changes the schema updates this file too (see `CLAUDE.md`). The doc says _what_ the 27 tables are; this file says _why_. Written 10 Dec 2026 and updated 11 Dec after the instructor's review: Restaurant is now the tenant, and a manager manages exactly one branch. The team approved the schema on 11 Dec.

## The big idea

The app is two things in one database:

1. **A public catalogue.** Every restaurant, branch and review is visible to diners, claimed or not. Most listings are never claimed.
2. **Private business areas.** Each restaurant's staff, insights and AI data are visible only to that restaurant.

**The tenant is the `Restaurant` itself.** Every restaurant is a tenant from the moment it is imported, and every row of its data carries `restaurantId` from the start. Claiming a restaurant doesn't create anything new for its data: it just gives the restaurant an owner (an OWNER membership) and sets `Restaurant.claimedAt`.

## Three kinds of tables

| Kind                 | `restaurantId`                        | Tables                                                                                                                                       | Why                                                                                                                                        |
| -------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Global               | none                                  | User, UserProfile, Session, MagicLink, UserCuisine, Cuisine, Area, Tag, Claim, ClaimDocument, ReviewReport, Favourite, ImportRun, ImportItem | They belong to a person, to the platform or to admins, not to a restaurant. Claim and ImportItem point to a restaurant but aren't its data |
| Tenant data, public  | required, set when the row is created | Branch, OpeningHours, BranchPhoto, BranchTag, Review, ReviewReply, ReviewSummary, BranchEmbedding                                            | Diners read all of it; the restaurant's staff write it once it's claimed                                                                   |
| Tenant data, private | required, set when the row is created | Membership, ReviewEmbedding, ReviewMention, BranchInsight                                                                                    | Only the restaurant's staff may read it, so it sits behind row-level security                                                              |

`Restaurant` itself is the tenant. Every `restaurantId` is a real foreign key to it, and it never changes after the row is created.

In the Tables tab: blue header = public tenant data, orange header = private tenant data, plain = global.

## Identity and tenancy

| Table                  | What it is                                                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                 | The account: email, first and last name, platform role (SUPER_ADMIN or MEMBER), suspended or not. Everyone has one: diners, owners, managers, admins |
| `UserProfile`          | Optional personal details (phone, address, bio). From the starter kit                                                                                |
| `Session`, `MagicLink` | Login, from the kit. In the `private` Postgres schema                                                                                                |
| `Membership`           | A person's **job** at one restaurant: OWNER, or MANAGER of exactly one branch (`branchId`)                                                           |
| `UserCuisine`          | A diner's 3 favourite cuisines, or none (picking is optional); "For You" starts from them                                                            |

**Account vs job.** `User` is the passport, `Membership` is the employee badge. Maria has both. Sara the diner has only the account. Owners and managers are still diners too: they browse and review other restaurants.

**Platform roles and suspension.** The starter kit had a third platform role, ORG_ADMIN; it went with the `Organization` table. The migration that removed it first turns any ORG_ADMIN user into a MEMBER, because changing the enum fails while a row still holds the old value (only the kit's seed accounts had it). `User.suspendedAt` marks an account an admin has suspended. The request guard refuses the account and ends the session it used, and no new sign-in link is sent or accepted. Admins set it from the admin users page, which also ends the account's other sessions (`SessionService.deleteAllUserSessions()`), and does so again before reinstating: one that isn't used during the suspension would work again after it.

**First and last name are two columns.** Reviews show "Maya M.", replies show "Rami" and the profile page edits the two names separately. A single `name` can't be split reliably: "Marie Claire Haddad" would show as "Marie C.". The migration that split it put the first word in `firstName` and the rest in `lastName`, so an account with a one-word name has an empty `lastName`.

Rules and where they're enforced:

| Rule                                                    | Enforced by                                                                              |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| One owner per restaurant, no co-owners                  | Partial unique index: one OWNER membership per restaurant                                |
| One restaurant per owner                                | Partial unique index: one OWNER membership per user                                      |
| A manager works for one restaurant only                 | Service check: one membership per user, across restaurants (`has_membership()`)          |
| A manager manages exactly one branch; an owner has none | CHECK on `Membership`: MANAGER ⇒ `branchId` set, OWNER ⇒ `branchId` null                 |
| A manager's branch belongs to their restaurant          | Composite foreign key: `(branchId, restaurantId)` must match a branch of that restaurant |

## Catalogue

| Table                    | What it is                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `Restaurant`             | The brand and the tenant: name, logo, description, one cuisine, `claimedAt`. Managed by the owner                                 |
| `Branch`                 | One location: map link, area, optional address, phone, price per person, rating. This is what diners search, favourite and review |
| `Cuisine`, `Area`, `Tag` | Shared lookup lists. An area is a Beirut neighbourhood or a town, and `Area.city` groups them                                     |
| `OpeningHours`           | One row per opening period                                                                                                        |
| `BranchPhoto`            | Photo files, with display order                                                                                                   |
| `BranchTag`              | Ambiance tags on a branch, with where each came from                                                                              |

Why it's built this way:

- **Restaurant and Branch are separate** because the requirements split them: restaurant-level settings belong to the owner, while hours, photos and replies happen per branch, and managers work per branch. Search results are branches ("gets 8 branches").
- **`claimedAt` marks a claimed restaurant.** Imports skip claimed restaurants (the owner's edits win), and the review-analysis and insight jobs run only for claimed ones.
- **Search fields sit on Branch**: area, price and rating. Cuisine comes from its restaurant.
- **No coordinates (decided 11 Dec).** Branch stores `mapUrl`, a link that opens the location in a maps app. "Near downtown" means "in the Downtown area", so `areaId` is required. Owners pick the area from a list.
- **Areas cover Lebanon (decided 14 Dec).** The listings span the whole country, so an area is either a Beirut neighbourhood or a town elsewhere, and `Area.city` groups them: "in Hamra" filters on the area, "in Beirut" on `city = 'Beirut'`. A town is one area and its own city.
- **`address` is optional (decided 14 Dec).** The real listings have a map link but no street address, so a branch page shows the map link and the area.
- **Cuisine is required, with an "Other" cuisine.** The import maps source cuisine names to the fixed list: a mapping in code first, then the LLM for names it doesn't know, limited to the list's slugs. Anything still unmatched becomes Other.
- **Small column rules:** `ratingAvg` is rounded to 1 decimal place; `dayOfWeek` 0 = Sunday, as in JavaScript; a review body is at most 2,000 characters; author columns are `SetNull` when an account is deleted (deletion itself comes later).
- **Opening hours are rows, not a JSON blob**, so SQL can answer "open now". Times are minutes after midnight in Lebanon's timezone (`Asia/Beirut`); `closesAt` above 1440 means it closes after midnight.
- **Tags remember their source** (IMPORT, OWNER, AI, ADMIN). The owner or a manager adds tags in the branch editor once the claim is approved; the claim form itself has no tags (decided 11 Dec). An admin can add them to any branch, with source ADMIN. `active = false` means the owner or an admin removed the tag, so a later import or AI run can't bring it back.
- **`ratingAvg` and `ratingCount` are stored on Branch** so search can sort on them quickly. They're recalculated in SQL from visible reviews on every review write, never by adding or subtracting, so they can't drift.
- **`externalSource` + `externalId` are unique** so a re-import updates the same row instead of creating duplicates.
- **`archivedAt`** soft-deletes a closed branch without losing its reviews.

## Claims

| Table           | What it is                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Claim`         | "I own this restaurant": points to the restaurant; business name, registration number, phone, status (PENDING, NEEDS_INFO, APPROVED, REJECTED). No tags: the owner adds them after approval |
| `ClaimDocument` | Uploaded proof. Several per claim, so asking for more proof just adds a file                                                                                                                |

- **Global, not tenant data:** the claimant isn't the restaurant's staff yet; admins decide.
- **In the `private` Postgres schema:** registration documents are sensitive. Files are only served through an admin route.
- **One open claim per account at a time:** a partial unique index.
- **Approving a claim is one short transaction:** set `Restaurant.claimedAt` (only if it's still null, so two approvals can't both win), create the claimant's OWNER membership, mark the claim APPROVED, and reject the other open claims on the restaurant. Submitting a claim locks the same restaurant row, so no open claim can slip in during an approval. The owner then adds ambiance tags in the branch editor. No data row changes: reviews, branches and the rest already carry `restaurantId`, so "past reviews become visible to the owner" happens on its own.

## Reviews and social

| Table          | What it is                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `Review`       | A diner review, or one imported from the source site (`source` = DINER or IMPORT; imported ones have `authorName` and no user) |
| `ReviewReply`  | The owner's or manager's public reply. One per review                                                                          |
| `ReviewReport` | Someone flags a review for admins. One report per person per review                                                            |
| `Favourite`    | A diner's saved branches. One flat list                                                                                        |

- **Overall `rating` is required;** Food, Service, Value and Quiet are optional. Imported reviews may carry the breakdown too (decided 21 Dec: the import's generated reviews have one, so the scores card isn't empty on imported branches).
- **No "one review per branch" unique key:** a diner may review the same branch again after 7 days. That's a service check, not a database rule. Hidden and deleted reviews count towards the 7 days: otherwise deleting a review and posting it again would get round the limit, and round the admin who hid it. The check runs under the branch row lock, so two requests at once can't both pass.
- **Soft deletes:** the author deletes (`deletedAt`), an admin hides (`hiddenAt`, with who and why) and can unhide. Owners can only reply and report, never hide. Authors still see their own hidden review, so they know why it left the page. They can delete it but not edit it, because an edit would change what the admin judged.
- **One view, `VisibleReview`** (not deleted, not hidden), is what every reader uses: pages, averages, summaries, search, embeddings. Jobs read it, so a hidden review never goes into new AI output; output already stored is handled by the moderation rule under AI.
- **Replies are public tenant data:** diners read them, and only the restaurant's staff write them. A composite foreign key keeps a reply in the same restaurant as its review.
- **"New reviews" on the owner dashboard** = reviews with no reply yet. No extra column.

## AI

| Table             | Visible to              | What it is                                                                                        |
| ----------------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| `ReviewSummary`   | Everyone                | The branch page card: headline, "Loved" and "Watch out" lists, from the newest 50 visible reviews |
| `BranchEmbedding` | Everyone                | The vector behind diner AI search ("quiet Italian spot under $30")                                |
| `ReviewEmbedding` | That restaurant's staff | Review vectors used to suggest replies                                                            |
| `ReviewMention`   | That restaurant's staff | What each review praises or complains about (aspect + sentiment + detail)                         |
| `BranchInsight`   | The owner               | Monthly praise and complaints per branch, counted from `ReviewMention`                            |

- **Background jobs write every AI table; pages only read them.** That keeps pages fast and LLM costs predictable. Suggested replies are drafted on click and not stored.
- **Embeddings come from OpenAI `text-embedding-3-small`** (decided 11 Dec): 1,536 numbers per vector, so the columns are `vector(1536)`. That fits pgvector's HNSW index, which handles up to 2,000 dimensions.
- **`sourceHash`** lets a job skip regenerating when the input reviews haven't changed. **`model`** records which model produced the output.
- **Editing, hiding, deleting or unhiding a review refreshes the stored AI output that could quote it** (decided 15 Dec; editing added 16 Dec, since an edited review stays visible but its old text is still in the stored output). Stored output isn't linked to the reviews it was written from, so reading `VisibleReview` only protects the next run. The same transaction that changes the review deletes the branch's `ReviewSummary` (the card disappears), its `BranchEmbedding` (the branch text includes the summary, so public search stops ranking on the old wording; the branch drops out of search until it is embedded again) and its `BranchInsight` for the month the review was posted, since an insight's `example` can quote the review. An edit also deletes that review's `ReviewMention` and `ReviewEmbedding` rows: they describe the old text, and an insight rebuilt from them would quote it again. After the transaction commits, the summary job and the branch's embed job are queued, plus analyse-review for an edited review in a claimed restaurant: BullMQ writes to Redis, which can't join a Postgres transaction, and a job queued inside it could finish before the commit and read the old reviews. If queuing fails, the branch shows no summary until the next review change, which fails safe. The summary job writes only if the `sourceHash` of the branch's visible reviews still matches the one it started from, so an older run can't write stale text back. The embed job does the same: it calls OpenAI outside any transaction, then saves in a short transaction that locks the branch row (which the review write locks first, see below) and rebuilds the branch text, and skips the save (queuing the branch again) if the text changed. The hash covers each review's `id` and `updatedAt`, so an edit changes it. Readers of `ReviewMention` and `ReviewEmbedding`, the insight job included, join `VisibleReview`, so a hidden review drops out of them at once.
- **The nightly insight job rebuilds every month that needs it, and can't write back a review that was moderated while it ran** (decided 16 Dec). It rebuilds the current month, plus any earlier month that has mentions of visible reviews but no `BranchInsight` row: that is how a month deleted by the rule above comes back. A month whose mentions all belong to hidden or deleted reviews stays empty. When it starts, the job notes the IDs of the month's visible mentions. It calls the LLM outside any transaction, then writes in a short transaction that first locks the branch row (`SELECT … FROM "Branch" WHERE id = $1 FOR UPDATE`) and reads those IDs again; if they changed, it skips the write and the next night tries again. Every review write takes that lock first, before any other change in its transaction (decided 18 Dec), so a hide, delete, unhide or edit can't commit between the check and the write. Taking it first matters: if the lock came only with the `ratingAvg` update at the end, a job could lock the branch in between, read the not-yet-moderated data and save output built from it after the write's deletes had already run, or the two would deadlock over the `BranchEmbedding` row.
- **One summary and one vector per branch, one vector per review;** a review can have several mentions. Every AI row carries `restaurantId`, and composite foreign keys keep it in the same restaurant as its branch and review.
- **Prisma can't read or write `vector` columns** (they're `Unsupported` in the schema), so embedding jobs and `vectorSearch()` use raw SQL.
- **The HNSW indexes cover one model** (`WHERE model = 'text-embedding-3-small'`), for two reasons (decided 15 Dec). Vectors from different models can't be compared, so a search must filter on the model anyway. And Prisma can't declare an HNSW index: it would drop a plain one in the next migration, but it leaves partial indexes alone. A search writes the model into its SQL as a constant, or Postgres won't use the index. Changing the model later means a migration with a new index, then re-embedding everything.
- **Branch vectors are public, review vectors are private,** because diner search covers every branch, claimed or not, while reply suggestions exist only for claimed restaurants.
- **`BranchInsight`** = one row per branch per calendar month, refreshed nightly. Admins can't see it. Its `praise` and `complaints` are Json lists of `{aspect, count, example}` (decided 11 Dec): written once a month and only displayed.
- **`ReviewMention.reviewCreatedAt`** is a copy of the review's date, so monthly counts don't need a join.

## Imports

| Table        | What it is                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------ |
| `ImportRun`  | One import run: source, status, counts (created, updated, skipped, failed), who started it |
| `ImportItem` | One line per record touched, with the action taken and what changed                        |

- **Every import is logged,** as the requirements ask, and the admin panel reads these tables.
- **The owner's edits win:** once a restaurant is claimed, an import leaves it alone and logs `SKIPPED_CLAIMED`.
- **A run's `status`** is RUNNING until it ends, then SUCCEEDED, PARTIAL (some items failed) or FAILED. `source` matches the `externalSource` the run writes on restaurants and branches.
- **An item is written once and never changed.** It names the record by `entity` (RESTAURANT, BRANCH or REVIEW) and `externalId`; `changes` holds the fields an update changed, and `error` why an item failed.
- **Logs outlive what they point to:** deleting a restaurant or the admin who started a run sets `ImportItem.restaurantId` or `ImportRun.triggeredById` to null, and deleting a run deletes its items. `triggeredById` is also null for a run started from the command line.

## How tenants stay apart

1. **Prisma extension** (`PrismaService.forTenant()`): adds `where restaurantId = …` to owner-portal queries and tenant jobs in one central place, not in each handler, and for a manager narrows them to their branch. It sets `restaurantId` on new rows and refuses to change it. It refuses global tables: those without `restaurantId`, and `Claim` and `ImportItem`, which point to a restaurant but aren't its data. It also refuses what it can't scope: nested writes (a `connect` can move a row into another restaurant through a composite relation) and raw SQL. `ReviewReply` has no `branchId`, so a manager's replies are narrowed through their review (decided 16 Dec: the column would save one lookup when a manager replies, which isn't worth a migration and another unique index on `Review`).

   Last, it refuses writes the staff may not make: deleting a branch (it's archived, because a delete would take its reviews with it) or the restaurant, changing a review (staff can only reply and report), and moving a reply to another review. A manager's client can read `Membership` but not change it, because managing the staff is the owner's job.

2. **Row-level security (RLS) in Postgres** (decided 11 Dec: it's in the plan, as PR 7) on the private tenant tables (Membership, ReviewEmbedding, ReviewMention, BranchInsight). The API connects as a restricted role, `restaurant_discovery_app_api`, so even raw SQL is filtered. Migrations, the seed, imports and foreign-key cascades run as the owner, which skips RLS.

   | Who the API acts for | `Membership`           | ReviewEmbedding, ReviewMention, BranchInsight |
   | -------------------- | ---------------------- | --------------------------------------------- |
   | Nobody set           | nothing                | nothing                                       |
   | A person             | reads their own        | nothing                                       |
   | An admin             | everything             | nothing, even when acting for a restaurant    |
   | A restaurant         | that restaurant's rows | that restaurant's rows                        |
   - **Who is asking is set per transaction** (`app.user_id` or `app.restaurant_id`, by `actingAs()` and `forTenant()`), so a pooled connection never carries it to the next request. Users can always read their own membership, so a request can find its restaurant. Whether someone is an admin is read from `User`, not from a setting.
   - **Hidden rows give no error,** they just aren't there. Three functions that run as the owner do what a caller must do to rows they can't see, and return no row: `has_membership()`, because an owner hiring someone must know if they work elsewhere, and `clear_branch_insight()` and `clear_review_analysis()`, because a diner editing or deleting a review, or an admin hiding one, must remove the output that quotes it.
   - **The role has no password in the migration:** `npm run db:role` sets it from `APP_DATABASE_URL`.
   - **It separates restaurants, not branches or public tables.** Keeping a manager to their branch, and staff from editing another restaurant's branches or replying to its reviews, is the Prisma extension's job. The database also trusts the restaurant the API sets.

3. **`vectorSearch()`:** the only way to run a vector search, and it refuses a call without a scope (public, or one restaurant).

Plus two ways to keep the data itself consistent:

- **`restaurantId` is set when a row is created and never changes.** The service copies it from the branch. Composite foreign keys on `(branchId, restaurantId)` and `(reviewId, restaurantId)` make the database refuse a row whose `restaurantId` doesn't match its branch or review. No trigger is needed.
- **The membership is loaded on every request,** so a role change or a suspension applies at once.

## Kept out of the database on purpose

| Data                       | Lives in                                          |
| -------------------------- | ------------------------------------------------- |
| AI search quota (30 a day) | Redis counter                                     |
| Search refinement state    | The browser                                       |
| Suggested reply drafts     | Not stored; drafted on click                      |
| Page views                 | Not tracked; analytics come from stored data only |

## What Prisma can't express

These go in hand-written migration SQL (made with `--create-only` and flagged in the PR): the pgvector extension and its HNSW indexes (partial, one per embedding model), `pg_trgm` keyword-search indexes, the `VisibleReview` view, the partial unique indexes (one owner per restaurant, one restaurant per owner, one open claim per user), CHECKs (ratings 1–5, opening minutes in range, a manager has a branch and an owner doesn't) and the RLS policies. The composite foreign keys are plain Prisma relations.

## Questions the team may ask

**Why is there no `Organization` table any more?**
Each organization was always exactly one restaurant, so it only acted as a "this restaurant is claimed" pointer, and it forced a step that stamped `organizationId` onto every row at claim time. The instructor suggested making the restaurant the tenant (11 Dec). Now every row has its `restaurantId` from the start, claiming is one small transaction, and the confusing `Organization.createdById` is gone.

**Why doesn't Restaurant have an `ownerId`, or Branch a `managerId`?**
The owner is the OWNER membership of the restaurant, so an `ownerId` column would be a second copy that can drift. A manager's branch is stored on their membership (`Membership.branchId`), not on the branch: removing a manager is one deleted row, and a branch can still have more than one manager.

**Why separate User and Membership? Isn't a manager just a user?**
A manager _is_ a user; the membership is their job. Keeping the job separate means removing a manager is one deleted row (they keep their diner account, reviews and favourites), and the staff list is protected by RLS like other private tenant data. **The Final Project Guide also requires it:** "a `Membership` linking users to one or more tenants with a role". The starter kit put the role and `organizationId` straight on `User`; we moved them out.

**The Guide says every semantic search must filter by tenant. Doesn't the public diner search break that?**
Diner search has to compare branches of every restaurant, so it can't be locked to one. We decided on 11 Dec to keep it public. Branch vectors are built only from what the public branch page already shows, so no restaurant's private data can appear in another's results, which is the Guide's stated goal. Everything private (review vectors, mentions, insights) is always filtered by `restaurantId`, and review vectors alone meet the "embeddings scoped per tenant" must-have. The team confirmed this on 15 Dec; we told the instructor on 16 Dec and he confirmed it's fine.

**Why is `restaurantId` repeated on OpeningHours, BranchPhoto and the rest when Branch already has it?**
The Guide asks for the tenant id on every tenant table, and both the Prisma filter and RLS check a column on the row itself. The composite foreign keys make sure the copy always matches the branch.

## Coming from Mongo

| Mongo habit                                          | Here                                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Collection / document                                | Table / row                                                                                            |
| Store another document's `_id`                       | Foreign key, and the database checks the row exists                                                    |
| An array of ids inside a document (favourites, tags) | A join table: Favourite, BranchTag, UserCuisine                                                        |
| Embed opening hours inside the branch document       | Separate rows, so SQL can filter "open now"                                                            |
| Unique index                                         | Unique constraint (`@@unique`)                                                                         |
| Filter `{ deleted: false }` in every query           | One view, `VisibleReview`                                                                              |
| Remember to add `tenantId` to every query            | The Prisma extension adds `restaurantId`; RLS blocks private rows in the database even if code forgets |

## Still open

All 10 column choices were decided on 11 Dec. The data source was settled on 14 Dec: the instructor shared real listings from across Lebanon, so the import feature stays and imports that file. We keep restaurants only (cafés, bars, bakeries, wine bars and wineries are left out), and each listing's cuisine and area were checked by hand. The listings are real, so they are never committed: the file lives in the git-ignored `packages/database/data/` folder. The reviews, opening hours, prices and the tags of 4 branches in that file are generated samples.

Also not recorded yet: the LLM provider for review summaries, insights, turning search sentences into filters, and suggested replies. Embeddings are OpenAI; the Guide asks for the AI provider to be chosen and documented.
