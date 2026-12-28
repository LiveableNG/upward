-- Additive migration: upfront Total Package fees and Stage-1 default contract template on Alliance listings

ALTER TABLE "upward_alliance_listing"
  ADD COLUMN IF NOT EXISTS "packageFees" JSONB,
  ADD COLUMN IF NOT EXISTS "documentTemplateId" INTEGER;

CREATE INDEX IF NOT EXISTS "upward_alliance_listing_documentTemplateId_idx"
  ON "upward_alliance_listing"("documentTemplateId");
