-- Hand-written (flagged in the PR): keeps existing names, in one transaction.
-- The first word becomes the first name and the rest the last name, so
-- "Rita El Khoury" splits as expected. A one-word name gets an empty last name.
BEGIN;

ALTER TABLE "User" ADD COLUMN "firstName" TEXT, ADD COLUMN "lastName" TEXT;

UPDATE "User" SET
  "firstName" = COALESCE(substring("name" FROM '^\s*(\S+)'), ''),
  "lastName" = COALESCE(substring("name" FROM '^\s*\S+\s+(\S.*?)\s*$'), '');

ALTER TABLE "User"
  ALTER COLUMN "firstName" SET NOT NULL,
  ALTER COLUMN "lastName" SET NOT NULL,
  DROP COLUMN "name";

COMMIT;
