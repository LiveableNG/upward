-- CreateEnum
CREATE TYPE "CoResidentStatus" AS ENUM ('PENDING_SIGNUP', 'PENDING_APPROVAL', 'ACTIVE', 'DECLINED', 'REVOKED', 'LEFT');

-- AlterTable
ALTER TABLE "upward_rent_vault" ADD COLUMN "userPropertyId" INTEGER;

-- CreateTable
CREATE TABLE "upward_co_resident" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "userPropertyId" INTEGER NOT NULL,
    "invitedByUserId" INTEGER NOT NULL,
    "userId" INTEGER,
    "inviteeFirstName" TEXT,
    "inviteeLastName" TEXT,
    "inviteeEmail" TEXT,
    "inviteeEmailHash" TEXT,
    "inviteePhone" TEXT,
    "inviteePhoneHash" TEXT,
    "relationship" TEXT,
    "inviteToken" TEXT NOT NULL,
    "inviteExpiresAt" TIMESTAMP(3) NOT NULL,
    "status" "CoResidentStatus" NOT NULL DEFAULT 'PENDING_SIGNUP',
    "accessPreset" TEXT NOT NULL DEFAULT 'FULL',
    "canPayRent" BOOLEAN NOT NULL DEFAULT true,
    "canSaveRent" BOOLEAN NOT NULL DEFAULT true,
    "canAccessComplaintsAndVisitors" BOOLEAN NOT NULL DEFAULT true,
    "canAccessBillsAndDocuments" BOOLEAN NOT NULL DEFAULT true,
    "externalCoTenantId" TEXT,
    "gtSyncStatus" TEXT,
    "approvedAt" TIMESTAMP(3),
    "declinedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "leftAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "upward_co_resident_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "upward_co_resident_uuid_key" ON "upward_co_resident"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "upward_co_resident_inviteToken_key" ON "upward_co_resident"("inviteToken");

-- CreateIndex
CREATE INDEX "upward_co_resident_userPropertyId_status_idx" ON "upward_co_resident"("userPropertyId", "status");

-- CreateIndex
CREATE INDEX "upward_co_resident_userId_status_idx" ON "upward_co_resident"("userId", "status");

-- CreateIndex
CREATE INDEX "upward_co_resident_inviteeEmailHash_idx" ON "upward_co_resident"("inviteeEmailHash");

-- CreateIndex
CREATE INDEX "upward_co_resident_inviteePhoneHash_idx" ON "upward_co_resident"("inviteePhoneHash");

-- CreateIndex
CREATE INDEX "upward_co_resident_inviteToken_idx" ON "upward_co_resident"("inviteToken");

-- CreateIndex
CREATE INDEX "upward_rent_vault_userPropertyId_idx" ON "upward_rent_vault"("userPropertyId");

-- AddForeignKey
ALTER TABLE "upward_rent_vault" ADD CONSTRAINT "upward_rent_vault_userPropertyId_fkey" FOREIGN KEY ("userPropertyId") REFERENCES "upward_user_property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upward_co_resident" ADD CONSTRAINT "upward_co_resident_userPropertyId_fkey" FOREIGN KEY ("userPropertyId") REFERENCES "upward_user_property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upward_co_resident" ADD CONSTRAINT "upward_co_resident_invitedByUserId_fkey" FOREIGN KEY ("invitedByUserId") REFERENCES "upward_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upward_co_resident" ADD CONSTRAINT "upward_co_resident_userId_fkey" FOREIGN KEY ("userId") REFERENCES "upward_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
