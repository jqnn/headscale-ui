-- AlterTable
ALTER TABLE "Account" ADD COLUMN "displayName" TEXT;
ALTER TABLE "Account" ADD COLUMN "picture" TEXT;
ALTER TABLE "Account" ADD COLUMN "subject" TEXT;
ALTER TABLE "Account" ADD COLUMN "automatic" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Account" ADD COLUMN "personId" TEXT;
ALTER TABLE "Account" ADD COLUMN "personCreated" DATETIME;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN "idToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Account_subject_key" ON "Account"("subject");

-- CreateIndex
CREATE UNIQUE INDEX "Account_personId_key" ON "Account"("personId");

-- There is now exactly one owner: the account from the setup, which is the
-- oldest admin. Everyone else keeps their permissions.
UPDATE "Account" SET "role" = 'owner'
WHERE "id" = (
    SELECT "id" FROM "Account" WHERE "role" = 'admin' ORDER BY "createdAt", "id" LIMIT 1
);
