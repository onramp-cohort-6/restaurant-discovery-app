-- Hand-written (flagged in the PR): row-level security, which Prisma can't
-- express in schema.prisma. See "How tenants stay apart" in docs/schema-logic.md.
--
-- The API connects as restaurant_discovery_app_api, which these policies apply
-- to. Migrations, the seed and imports connect as the owner, which skips them,
-- and so do foreign-key cascades.

-- 1. The API's role. Roles belong to the whole server, not to one database, so
-- it may exist already. It can't sign in until `npm run db:role` gives it a
-- password, which is never written here.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'restaurant_discovery_app_api') THEN
    CREATE ROLE "restaurant_discovery_app_api" NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA "public", "private" TO "restaurant_discovery_app_api";
-- Not TRUNCATE: it ignores row-level security
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public", "private" TO "restaurant_discovery_app_api";
-- Tables and sequences that later migrations create
ALTER DEFAULT PRIVILEGES IN SCHEMA "public", "private"
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "restaurant_discovery_app_api";
ALTER DEFAULT PRIVILEGES IN SCHEMA "public", "private"
  GRANT USAGE, SELECT ON SEQUENCES TO "restaurant_discovery_app_api";

-- Prisma's own table. It is missing in the shadow database `migrate dev` uses
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON "public"."_prisma_migrations" FROM "restaurant_discovery_app_api";
  END IF;
END
$$;

-- 2. Who is asking. The API sets one of the two for a single transaction
-- (PrismaService.actingAs() and forTenant()). A setting that was used before on
-- the same connection reads as '' afterwards, so that counts as not set.
CREATE FUNCTION "public"."app_user_id"() RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.user_id', true), '') $$;

CREATE FUNCTION "public"."app_restaurant_id"() RETURNS text
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.restaurant_id', true), '') $$;

-- Read from the account, not from a setting the API could get wrong
CREATE FUNCTION "public"."app_is_admin"() RETURNS boolean
  LANGUAGE sql STABLE
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM "public"."User"
      WHERE "id" = "public"."app_user_id"()
        AND "role" = 'SUPER_ADMIN'
        AND "suspendedAt" IS NULL
    )
  $$;

-- 3. The policies. Without a user or a restaurant, no row matches. Each call
-- sits in a sub-select so Postgres runs it once per query, not once per row.
ALTER TABLE "Membership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReviewEmbedding" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ReviewMention" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BranchInsight" ENABLE ROW LEVEL SECURITY;

-- Anyone can read their own membership: it is how a request finds its restaurant
CREATE POLICY "Membership_own" ON "Membership"
  FOR SELECT TO "restaurant_discovery_app_api"
  USING ("userId" = (SELECT "public"."app_user_id"()));

CREATE POLICY "Membership_restaurant_or_admin" ON "Membership"
  FOR ALL TO "restaurant_discovery_app_api"
  USING (
    "restaurantId" = (SELECT "public"."app_restaurant_id"())
    OR (SELECT "public"."app_is_admin"())
  );

-- Never an admin, even one acting for the restaurant
CREATE POLICY "ReviewEmbedding_restaurant" ON "ReviewEmbedding"
  FOR ALL TO "restaurant_discovery_app_api"
  USING (
    "restaurantId" = (SELECT "public"."app_restaurant_id"())
    AND NOT (SELECT "public"."app_is_admin"())
  );

CREATE POLICY "ReviewMention_restaurant" ON "ReviewMention"
  FOR ALL TO "restaurant_discovery_app_api"
  USING (
    "restaurantId" = (SELECT "public"."app_restaurant_id"())
    AND NOT (SELECT "public"."app_is_admin"())
  );

CREATE POLICY "BranchInsight_restaurant" ON "BranchInsight"
  FOR ALL TO "restaurant_discovery_app_api"
  USING (
    "restaurantId" = (SELECT "public"."app_restaurant_id"())
    AND NOT (SELECT "public"."app_is_admin"())
  );

-- 4. What the API must do to rows the caller can't see. These run as the owner,
-- so each does one narrow thing and shows no row. The fixed search_path stops a
-- caller from swapping in a table of their own.

-- A person holds one membership across all restaurants, which an owner hiring
-- them can't check from their own rows
CREATE FUNCTION "public"."has_membership"("user_id" text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp
  AS $$ SELECT EXISTS (SELECT 1 FROM "public"."Membership" WHERE "userId" = "user_id") $$;

-- A diner changing a review, or an admin hiding one, removes the insight that
-- could quote it
CREATE FUNCTION "public"."clear_branch_insight"("branch_id" text, "restaurant_id" text, "period_start" date) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
  AS $$
    DELETE FROM "public"."BranchInsight"
    WHERE "branchId" = "branch_id" AND "restaurantId" = "restaurant_id" AND "periodStart" = "period_start"
  $$;

-- After an edit: what was read from the old text
CREATE FUNCTION "public"."clear_review_analysis"("review_id" text, "restaurant_id" text) RETURNS void
  LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp
  AS $$
    DELETE FROM "public"."ReviewMention" WHERE "reviewId" = "review_id" AND "restaurantId" = "restaurant_id";
    DELETE FROM "public"."ReviewEmbedding" WHERE "reviewId" = "review_id" AND "restaurantId" = "restaurant_id";
  $$;

REVOKE ALL ON FUNCTION
  "public"."has_membership"(text),
  "public"."clear_branch_insight"(text, text, date),
  "public"."clear_review_analysis"(text, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
  "public"."has_membership"(text),
  "public"."clear_branch_insight"(text, text, date),
  "public"."clear_review_analysis"(text, text)
  TO "restaurant_discovery_app_api";
