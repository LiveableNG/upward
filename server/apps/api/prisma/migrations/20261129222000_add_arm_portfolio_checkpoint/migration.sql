ALTER TABLE "upward_rent_vault" ADD COLUMN IF NOT EXISTS "armHoldingMembershipId" TEXT;

CREATE TABLE IF NOT EXISTS "upward_arm_portfolio_checkpoint" (
    "id" SERIAL NOT NULL,
    "membershipId" TEXT NOT NULL,
    "accountNumber" TEXT,
    "lastUnits" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lastUnitPrice" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "lastMarketValueKobo" BIGINT NOT NULL DEFAULT 0,
    "lastCurrentBalanceKobo" BIGINT NOT NULL DEFAULT 0,
    "lastAccruedInterestKobo" BIGINT NOT NULL DEFAULT 0,
    "lastTotalValueKobo" BIGINT NOT NULL DEFAULT 0,
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "upward_arm_portfolio_checkpoint_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_arm_portfolio_checkpoint_membershipId_key"
    ON "upward_arm_portfolio_checkpoint"("membershipId");
