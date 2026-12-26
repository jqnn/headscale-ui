-- AlterTable
ALTER TABLE "Account" ADD COLUMN "groups" TEXT;
ALTER TABLE "Account" ADD COLUMN "recoveryCodes" TEXT;
ALTER TABLE "Account" ADD COLUMN "totpSecret" TEXT;
ALTER TABLE "Account" ADD COLUMN "totpSince" DATETIME;
ALTER TABLE "Account" ADD COLUMN "totpStep" INTEGER;

-- CreateTable
CREATE TABLE "PolicyRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT,
    "summary" TEXT NOT NULL,
    "before" TEXT NOT NULL,
    "after" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "BlockedDevice" (
    "machineKey" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Invite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "personCreated" DATETIME NOT NULL,
    "personName" TEXT NOT NULL,
    "devices" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "InviteUse" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inviteId" TEXT NOT NULL,
    "slot" TEXT NOT NULL,
    "keyId" TEXT,
    "secret" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "joinedAt" DATETIME,
    "device" TEXT,
    CONSTRAINT "InviteUse_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "Invite" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "PolicyRevision_createdAt_idx" ON "PolicyRevision"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invite_tokenHash_key" ON "Invite"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "InviteUse_inviteId_slot_key" ON "InviteUse"("inviteId", "slot");
