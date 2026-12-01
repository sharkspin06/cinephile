-- Remember on the server who has seen the "It's a match!" popup, so it shows once per account
-- (it used to be remembered per browser and came back after logging out)

-- AlterTable
ALTER TABLE "matches" ADD COLUMN "user1Celebrated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "matches" ADD COLUMN "user2Celebrated" BOOLEAN NOT NULL DEFAULT false;

-- Matches made before this change count as already celebrated, so nobody sees old ones again
UPDATE "matches" SET "user1Celebrated" = true, "user2Celebrated" = true;
