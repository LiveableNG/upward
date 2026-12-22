-- Additive, idempotent migration for Upward Alliance Federated Identity,
-- Verification & Company Directory, Bulk Multi-Unit Listings, Flexible Rent Plans,
-- Per-Listing Commission Splits, Dual Multi-Property Share Tracking, and 1-Level Sub-Agent Hierarchy.
-- Safe to apply via: npx prisma migrate deploy --schema=./prisma/schema

-- 1. Create Enums
DO $$ BEGIN
  CREATE TYPE "UpwardAllianceIdentitySource" AS ENUM ('UPWARD_PM', 'GOOD_TENANTS', 'ALLIANCE_DIRECT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceVerificationStatus" AS ENUM ('UNVERIFIED', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceVerificationMethod" AS ENUM ('NIESV', 'COMPANY_DIRECTORY', 'PRINCIPAL_SUPERVISION', 'ADMIN_OVERRIDE');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceCompanyStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceSubAgentStatus" AS ENUM ('PENDING', 'APPROVED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceShareAudience" AS ENUM ('PM', 'TENANT');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "UpwardAllianceShareEventType" AS ENUM ('LINK_OPENED', 'LISTING_VIEWED', 'SAVED', 'REFERRED', 'INQUIRY_SUBMITTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- 2. Create Company Directory Table
CREATE TABLE IF NOT EXISTS "upward_alliance_company" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "slug" VARCHAR(200) NOT NULL,
  "rcNumber" VARCHAR(100),
  "website" VARCHAR(255),
  "address" VARCHAR(255),
  "isPreVetted" BOOLEAN NOT NULL DEFAULT false,
  "status" "UpwardAllianceCompanyStatus" NOT NULL DEFAULT 'PENDING',
  "adminProfileId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_alliance_company_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_company_uuid_key" ON "upward_alliance_company"("uuid");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_company_slug_key" ON "upward_alliance_company"("slug");
CREATE INDEX IF NOT EXISTS "upward_alliance_company_status_idx" ON "upward_alliance_company"("status");
CREATE INDEX IF NOT EXISTS "upward_alliance_company_isPreVetted_idx" ON "upward_alliance_company"("isPreVetted");
CREATE INDEX IF NOT EXISTS "upward_alliance_company_name_idx" ON "upward_alliance_company"("name");

-- 3. Extend upward_alliance_pm_profile (Federated Identity, Verification, 1-Level Sub-Agent Hierarchy, OTP)
ALTER TABLE "upward_alliance_pm_profile"
  ADD COLUMN IF NOT EXISTS "source" "UpwardAllianceIdentitySource" NOT NULL DEFAULT 'UPWARD_PM',
  ADD COLUMN IF NOT EXISTS "externalPmId" TEXT,
  ADD COLUMN IF NOT EXISTS "displayName" TEXT,
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "companyName" TEXT,
  ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "verificationStatus" "UpwardAllianceVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  ADD COLUMN IF NOT EXISTS "verificationMethod" "UpwardAllianceVerificationMethod",
  ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "niesvNumber" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "verificationDocUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "companyId" INTEGER,
  ADD COLUMN IF NOT EXISTS "companyMembershipStatus" "UpwardAllianceCompanyStatus",
  ADD COLUMN IF NOT EXISTS "parentProfileId" INTEGER,
  ADD COLUMN IF NOT EXISTS "subAgentStatus" "UpwardAllianceSubAgentStatus",
  ADD COLUMN IF NOT EXISTS "principalSlug" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "otpCodeHash" TEXT,
  ADD COLUMN IF NOT EXISTS "otpExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_pm_profile_source_externalPmId_key"
  ON "upward_alliance_pm_profile"("source", "externalPmId");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_pm_profile_principalSlug_key"
  ON "upward_alliance_pm_profile"("principalSlug");
CREATE INDEX IF NOT EXISTS "upward_alliance_pm_profile_source_idx"
  ON "upward_alliance_pm_profile"("source");
CREATE INDEX IF NOT EXISTS "upward_alliance_pm_profile_verificationStatus_idx"
  ON "upward_alliance_pm_profile"("verificationStatus");
CREATE INDEX IF NOT EXISTS "upward_alliance_pm_profile_companyId_idx"
  ON "upward_alliance_pm_profile"("companyId");
CREATE INDEX IF NOT EXISTS "upward_alliance_pm_profile_parentProfileId_idx"
  ON "upward_alliance_pm_profile"("parentProfileId");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_pm_profile_companyId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_pm_profile"
      ADD CONSTRAINT "upward_alliance_pm_profile_companyId_fkey"
      FOREIGN KEY ("companyId") REFERENCES "upward_alliance_company"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_pm_profile_parentProfileId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_pm_profile"
      ADD CONSTRAINT "upward_alliance_pm_profile_parentProfileId_fkey"
      FOREIGN KEY ("parentProfileId") REFERENCES "upward_alliance_pm_profile"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 4. Extend upward_alliance_listing (Flexible Rent Plans & Per-Listing Commission Rules)
ALTER TABLE "upward_alliance_listing"
  ADD COLUMN IF NOT EXISTS "allowFlexibleRent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "allowedPaymentPlans" TEXT[] NOT NULL DEFAULT ARRAY['ANNUAL']::TEXT[],
  ADD COLUMN IF NOT EXISTS "coBrokerCommissionType" "UpwardAllianceCommissionType",
  ADD COLUMN IF NOT EXISTS "coBrokerCommissionRate" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "subAgentCommissionRate" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "shareWithParent" BOOLEAN NOT NULL DEFAULT true;

-- 5. Create Multi-Property Share Collection & Action Tracking Tables
CREATE TABLE IF NOT EXISTS "upward_alliance_share_collection" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "creatorProfileId" INTEGER NOT NULL,
  "audience" "UpwardAllianceShareAudience" NOT NULL DEFAULT 'TENANT',
  "title" VARCHAR(255),
  "note" TEXT,
  "recipientName" VARCHAR(150),
  "recipientEmail" VARCHAR(255),
  "recipientPhone" VARCHAR(50),
  "allowOtherAgents" BOOLEAN NOT NULL DEFAULT true,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_alliance_share_collection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_share_collection_uuid_key"
  ON "upward_alliance_share_collection"("uuid");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_share_collection_token_key"
  ON "upward_alliance_share_collection"("token");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_collection_creatorProfileId_idx"
  ON "upward_alliance_share_collection"("creatorProfileId");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_collection_audience_idx"
  ON "upward_alliance_share_collection"("audience");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_collection_createdAt_idx"
  ON "upward_alliance_share_collection"("createdAt");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_share_collection_creatorProfileId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_share_collection"
      ADD CONSTRAINT "upward_alliance_share_collection_creatorProfileId_fkey"
      FOREIGN KEY ("creatorProfileId") REFERENCES "upward_alliance_pm_profile"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "upward_alliance_share_collection_item" (
  "id" SERIAL NOT NULL,
  "collectionId" INTEGER NOT NULL,
  "listingId" INTEGER NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_alliance_share_collection_item_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_share_collection_item_collectionId_listingId_key"
  ON "upward_alliance_share_collection_item"("collectionId", "listingId");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_collection_item_collectionId_idx"
  ON "upward_alliance_share_collection_item"("collectionId");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_collection_item_listingId_idx"
  ON "upward_alliance_share_collection_item"("listingId");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_share_collection_item_collectionId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_share_collection_item"
      ADD CONSTRAINT "upward_alliance_share_collection_item_collectionId_fkey"
      FOREIGN KEY ("collectionId") REFERENCES "upward_alliance_share_collection"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_share_collection_item_listingId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_share_collection_item"
      ADD CONSTRAINT "upward_alliance_share_collection_item_listingId_fkey"
      FOREIGN KEY ("listingId") REFERENCES "upward_alliance_listing"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "upward_alliance_share_event" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "collectionId" INTEGER NOT NULL,
  "listingId" INTEGER,
  "eventType" "UpwardAllianceShareEventType" NOT NULL,
  "viewerProfileId" INTEGER,
  "viewerName" VARCHAR(150),
  "viewerEmail" VARCHAR(255),
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_alliance_share_event_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_share_event_uuid_key"
  ON "upward_alliance_share_event"("uuid");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_event_collectionId_idx"
  ON "upward_alliance_share_event"("collectionId");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_event_listingId_idx"
  ON "upward_alliance_share_event"("listingId");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_event_eventType_idx"
  ON "upward_alliance_share_event"("eventType");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_event_viewerProfileId_idx"
  ON "upward_alliance_share_event"("viewerProfileId");
CREATE INDEX IF NOT EXISTS "upward_alliance_share_event_createdAt_idx"
  ON "upward_alliance_share_event"("createdAt");

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_share_event_collectionId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_share_event"
      ADD CONSTRAINT "upward_alliance_share_event_collectionId_fkey"
      FOREIGN KEY ("collectionId") REFERENCES "upward_alliance_share_collection"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_share_event_viewerProfileId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_share_event"
      ADD CONSTRAINT "upward_alliance_share_event_viewerProfileId_fkey"
      FOREIGN KEY ("viewerProfileId") REFERENCES "upward_alliance_pm_profile"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
