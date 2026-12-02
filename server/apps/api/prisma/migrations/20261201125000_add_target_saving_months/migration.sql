-- Additive migration: custom shorter contribution window (`targetSavingMonths`) per rent vault

ALTER TABLE "upward_rent_vault"
  ADD COLUMN IF NOT EXISTS "targetSavingMonths" INTEGER;
