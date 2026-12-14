-- Hand-written (flagged in the PR): the whole migration is one transaction, so
-- a failure part-way leaves the database unchanged. Prisma's generated enum
-- change had its own BEGIN/COMMIT, which committed the role change on its own;
-- it was replaced by this outer one.
--
-- If it fails: Prisma only prints "current transaction is aborted"; the real
-- error is in `docker compose logs postgres`. Fix the cause, then, in
-- packages/database, mark the failed attempt as rolled back before retrying:
--   npx prisma migrate resolve --rolled-back 20261212151739_tenancy_cleanup
--   npm run db:deploy
BEGIN;

-- Hand-written data step (flagged in the PR): ORG_ADMIN is removed below, so
-- existing org admins become members first; otherwise the enum change fails on
-- databases that still hold the starter kit's seed data.
UPDATE "User" SET "role" = 'MEMBER' WHERE "role" = 'ORG_ADMIN';

-- AlterEnum
CREATE TYPE "UserRole_new" AS ENUM ('SUPER_ADMIN', 'MEMBER');
ALTER TABLE "public"."User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User" ALTER COLUMN "role" TYPE "UserRole_new" USING ("role"::text::"UserRole_new");
ALTER TYPE "UserRole" RENAME TO "UserRole_old";
ALTER TYPE "UserRole_new" RENAME TO "UserRole";
DROP TYPE "public"."UserRole_old";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

-- DropForeignKey
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_approvedById_fkey";

-- DropForeignKey
ALTER TABLE "Organization" DROP CONSTRAINT "Organization_createdById_fkey";

-- DropForeignKey
ALTER TABLE "User" DROP CONSTRAINT "User_organizationId_fkey";

-- DropIndex
DROP INDEX "User_organizationId_idx";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "organizationId",
ADD COLUMN     "suspendedAt" TIMESTAMP(3);

-- DropTable
DROP TABLE "Organization";

-- DropEnum
DROP TYPE "OrganizationStatus";

COMMIT;

