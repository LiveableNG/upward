-- Additive migration for per-holding ARM balance tracking & CRM approval/rejection metadata

ALTER TABLE "upward_kyc_verification"
  ADD COLUMN IF NOT EXISTS "armZanibalId" TEXT,
  ADD COLUMN IF NOT EXISTS "armFailureReason" TEXT;

CREATE TABLE IF NOT EXISTS "upward_arm_vault_holding" (
  "id"                   SERIAL PRIMARY KEY,
  "vaultId"              INTEGER NOT NULL,
  "membershipId"         TEXT NOT NULL,
  "productCode"          TEXT NOT NULL DEFAULT 'ARMMMF',
  "productAccountNumber" TEXT,
  "principalKobo"        BIGINT NOT NULL DEFAULT 0,
  "redeemedKobo"         BIGINT NOT NULL DEFAULT 0,
  "createdAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "upward_arm_vault_holding_vaultId_fkey"
    FOREIGN KEY ("vaultId") REFERENCES "upward_rent_vault"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_arm_vault_holding_vaultId_membershipId_productCode_key"
  ON "upward_arm_vault_holding"("vaultId", "membershipId", "productCode");

CREATE INDEX IF NOT EXISTS "upward_arm_vault_holding_membershipId_idx"
  ON "upward_arm_vault_holding"("membershipId");

-- Safe idempotent backfill for already-funded vaults that hold units under a resolved membershipId
INSERT INTO "upward_arm_vault_holding" ("vaultId", "membershipId", "productCode", "productAccountNumber", "principalKobo", "redeemedKobo", "createdAt", "updatedAt")
SELECT
  v."id",
  COALESCE(NULLIF(v."armHoldingMembershipId", ''), NULLIF(v."providerMembershipId", ''), '3005679'),
  'ARMMMF',
  COALESCE(NULLIF(v."armHoldingMembershipId", ''), NULLIF(v."providerMembershipId", ''), '3005679') || '-ARMMMF-01',
  v."currentPrincipalKobo",
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "upward_rent_vault" v
WHERE v."currentPrincipalKobo" > 0
  AND v."lockStatus" IN ('LOCKED', 'SETTLEMENT_READY')
  AND COALESCE(NULLIF(v."armHoldingMembershipId", ''), NULLIF(v."providerMembershipId", ''), '3005679') ~ '^\d+$'
ON CONFLICT ("vaultId", "membershipId", "productCode") DO NOTHING;
