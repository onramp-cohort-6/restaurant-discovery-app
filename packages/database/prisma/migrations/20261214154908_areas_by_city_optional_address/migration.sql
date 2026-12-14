-- Hand-written (flagged in the PR): the whole migration is one transaction, so
-- a failure part-way leaves the database unchanged. Recovery steps if it fails:
-- see the comment at the top of the tenancy_cleanup migration.
BEGIN;

-- AlterTable
-- Hand-written data step: every existing area is a Beirut neighbourhood, so
-- existing rows get city 'Beirut'. The default is dropped straight after, so
-- every new area must name its city.
ALTER TABLE "Area" ADD COLUMN     "city" TEXT NOT NULL DEFAULT 'Beirut';
ALTER TABLE "Area" ALTER COLUMN "city" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Branch" ALTER COLUMN "address" DROP NOT NULL;

COMMIT;
