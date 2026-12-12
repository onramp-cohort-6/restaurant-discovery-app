-- Hand-written (flagged in the PR): rules Prisma can't express in schema.prisma.
-- See CLAUDE.md ("The one exception") and docs/schema-logic.md.

-- One OWNER per restaurant (no co-owners)
CREATE UNIQUE INDEX "Membership_one_owner_per_restaurant" ON "Membership" ("restaurantId") WHERE "role" = 'OWNER';

-- One OWNER membership per user (an account owns at most one restaurant)
CREATE UNIQUE INDEX "Membership_one_owner_per_user" ON "Membership" ("userId") WHERE "role" = 'OWNER';

-- A MANAGER has exactly one branch; an OWNER has none
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_branch_matches_role"
  CHECK (("role" = 'OWNER' AND "branchId" IS NULL) OR ("role" = 'MANAGER' AND "branchId" IS NOT NULL));

-- One open (PENDING or NEEDS_INFO) claim per account at a time
CREATE UNIQUE INDEX "Claim_one_open_claim_per_user" ON "private"."Claim" ("claimantId") WHERE "status" IN ('PENDING', 'NEEDS_INFO');

-- Ratings are 1-5; the optional scores too when given
ALTER TABLE "Review" ADD CONSTRAINT "Review_ratings_in_range" CHECK (
  "rating" BETWEEN 1 AND 5
  AND ("foodRating" IS NULL OR "foodRating" BETWEEN 1 AND 5)
  AND ("serviceRating" IS NULL OR "serviceRating" BETWEEN 1 AND 5)
  AND ("valueRating" IS NULL OR "valueRating" BETWEEN 1 AND 5)
  AND ("quietRating" IS NULL OR "quietRating" BETWEEN 1 AND 5)
);

-- Opening hours: 0 = Sunday; minutes after midnight; closing after midnight
-- is up to 1440 minutes past opening
ALTER TABLE "OpeningHours" ADD CONSTRAINT "OpeningHours_times_in_range" CHECK (
  "dayOfWeek" BETWEEN 0 AND 6
  AND "opensAt" BETWEEN 0 AND 1439
  AND "closesAt" > "opensAt"
  AND "closesAt" <= "opensAt" + 1440
);

-- The one filter every reader uses: pages, averages, summaries, search, embeddings
CREATE VIEW "VisibleReview" AS
  SELECT * FROM "Review" WHERE "deletedAt" IS NULL AND "hiddenAt" IS NULL;
