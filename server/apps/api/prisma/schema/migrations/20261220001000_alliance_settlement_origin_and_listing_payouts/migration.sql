-- Additive idempotent migration for settlement account origin tagging and Alliance listing payout bindings
ALTER TABLE "upward_settlement_account"
  ADD COLUMN IF NOT EXISTS "origin" VARCHAR(30) NOT NULL DEFAULT 'UPWARD_PM';

CREATE INDEX IF NOT EXISTS "upward_settlement_account_origin_idx"
  ON "upward_settlement_account"("origin");

ALTER TABLE "upward_alliance_listing"
  ADD COLUMN IF NOT EXISTS "settlementAccountId" INTEGER,
  ADD COLUMN IF NOT EXISTS "splitProfileId" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_listing_settlementAccountId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_listing"
      ADD CONSTRAINT "upward_alliance_listing_settlementAccountId_fkey"
      FOREIGN KEY ("settlementAccountId") REFERENCES "upward_settlement_account"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'upward_alliance_listing_splitProfileId_fkey'
  ) THEN
    ALTER TABLE "upward_alliance_listing"
      ADD CONSTRAINT "upward_alliance_listing_splitProfileId_fkey"
      FOREIGN KEY ("splitProfileId") REFERENCES "upward_pm_split_profile"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "upward_alliance_listing_settlementAccountId_idx"
  ON "upward_alliance_listing"("settlementAccountId");

CREATE INDEX IF NOT EXISTS "upward_alliance_listing_splitProfileId_idx"
  ON "upward_alliance_listing"("splitProfileId");
