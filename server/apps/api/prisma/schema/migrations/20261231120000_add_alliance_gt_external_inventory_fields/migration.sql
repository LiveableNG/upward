-- Add Good Tenants external company / property / unit mapping columns for Alliance integration
ALTER TABLE "upward_alliance_pm_profile"
  ADD COLUMN IF NOT EXISTS "externalCompanyId" VARCHAR(64);

ALTER TABLE "upward_alliance_listing"
  ADD COLUMN IF NOT EXISTS "externalPropertyId" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "externalUnitId" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "externalPropertyLabel" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "externalUnitName" VARCHAR(255);

CREATE INDEX IF NOT EXISTS "upward_alliance_listing_externalPropertyId_idx"
  ON "upward_alliance_listing"("externalPropertyId");

CREATE INDEX IF NOT EXISTS "upward_alliance_listing_externalUnitId_idx"
  ON "upward_alliance_listing"("externalUnitId");
