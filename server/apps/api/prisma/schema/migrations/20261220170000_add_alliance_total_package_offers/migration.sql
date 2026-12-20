-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "UpwardAllianceOfferStatus" AS ENUM ('SENT', 'SIGNED', 'PAID', 'DECLINED', 'EXPIRED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceOfferItemCategory" AS ENUM ('RENT', 'COMMISSION', 'SERVICE_CHARGE', 'CAUTION', 'LEGAL', 'OTHER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "upward_alliance_offer" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "referralId" INTEGER NOT NULL,
  "listingId" INTEGER NOT NULL,
  "createdByPmId" INTEGER NOT NULL,
  "principalPmId" INTEGER NOT NULL,
  "baseRent" DOUBLE PRECISION NOT NULL,
  "commissionAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "otherFeesTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalPackageAmount" DOUBLE PRECISION NOT NULL,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'NGN',
  "documentTemplateId" INTEGER,
  "contractTitle" VARCHAR(255),
  "contractContent" TEXT,
  "sentDocumentId" INTEGER,
  "signedByName" VARCHAR(255),
  "signedSignatureData" TEXT,
  "signedAt" TIMESTAMP(3),
  "status" "UpwardAllianceOfferStatus" NOT NULL DEFAULT 'SENT',
  "paymentReference" VARCHAR(255),
  "paidAt" TIMESTAMP(3),
  "handoverStatus" VARCHAR(50),
  "notes" TEXT,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "upward_alliance_offer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "upward_alliance_offer_item" (
  "id" SERIAL NOT NULL,
  "offerId" INTEGER NOT NULL,
  "label" VARCHAR(150) NOT NULL,
  "category" "UpwardAllianceOfferItemCategory" NOT NULL DEFAULT 'OTHER',
  "amount" DOUBLE PRECISION NOT NULL,
  "isLocked" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "upward_alliance_offer_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_offer_uuid_key" ON "upward_alliance_offer"("uuid");
CREATE INDEX IF NOT EXISTS "upward_alliance_offer_referralId_idx" ON "upward_alliance_offer"("referralId");
CREATE INDEX IF NOT EXISTS "upward_alliance_offer_listingId_idx" ON "upward_alliance_offer"("listingId");
CREATE INDEX IF NOT EXISTS "upward_alliance_offer_principalPmId_idx" ON "upward_alliance_offer"("principalPmId");
CREATE INDEX IF NOT EXISTS "upward_alliance_offer_status_idx" ON "upward_alliance_offer"("status");
CREATE INDEX IF NOT EXISTS "upward_alliance_offer_item_offerId_idx" ON "upward_alliance_offer_item"("offerId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "upward_alliance_offer"
    ADD CONSTRAINT "upward_alliance_offer_referralId_fkey"
    FOREIGN KEY ("referralId") REFERENCES "upward_alliance_referral"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "upward_alliance_offer_item"
    ADD CONSTRAINT "upward_alliance_offer_item_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "upward_alliance_offer"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
