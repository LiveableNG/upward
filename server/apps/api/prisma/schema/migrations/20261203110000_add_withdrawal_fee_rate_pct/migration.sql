-- AlterTable
ALTER TABLE "upward_platform_rate_config"
ADD COLUMN IF NOT EXISTS "withdrawalFeeRatePct" DOUBLE PRECISION NOT NULL DEFAULT 1.0;
