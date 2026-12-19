-- Additive idempotent migration for Upward Alliance one-time agent fee inclusion in first payment
ALTER TABLE "upward_alliance_listing"
  ADD COLUMN IF NOT EXISTS "includeCommissionInTotal" BOOLEAN NOT NULL DEFAULT true;
