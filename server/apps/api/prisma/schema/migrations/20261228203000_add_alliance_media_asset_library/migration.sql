-- Persistent Play Store-style media asset library for Upward Alliance listings
CREATE TABLE IF NOT EXISTS "upward_alliance_media_asset" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "pmId" INTEGER NOT NULL,
    "propertyId" INTEGER,
    "propertyUuid" VARCHAR(64),
    "label" VARCHAR(180),
    "storageKey" VARCHAR(500) NOT NULL,
    "publicUrl" VARCHAR(1000) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "uploadedByEmployeeId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "upward_alliance_media_asset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_alliance_media_asset_uuid_key"
    ON "upward_alliance_media_asset"("uuid");

CREATE INDEX IF NOT EXISTS "upward_alliance_media_asset_pmId_createdAt_idx"
    ON "upward_alliance_media_asset"("pmId", "createdAt");

CREATE INDEX IF NOT EXISTS "upward_alliance_media_asset_pmId_propertyId_idx"
    ON "upward_alliance_media_asset"("pmId", "propertyId");

CREATE INDEX IF NOT EXISTS "upward_alliance_media_asset_storageKey_idx"
    ON "upward_alliance_media_asset"("storageKey");
