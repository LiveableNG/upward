-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "UserVoucherStatus" AS ENUM ('AVAILABLE', 'RESERVED', 'REDEEMED', 'EXPIRED', 'REVOKED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "upward_user_voucher" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "campaignId" INTEGER,
    "packCode" VARCHAR(64) NOT NULL,
    "slotNumber" INTEGER NOT NULL,
    "amountKobo" BIGINT NOT NULL,
    "minOrderKobo" BIGINT NOT NULL DEFAULT 1000000,
    "status" "UserVoucherStatus" NOT NULL DEFAULT 'AVAILABLE',
    "orderId" INTEGER,
    "idempotencyKey" VARCHAR(150) NOT NULL,
    "reservedAt" TIMESTAMP(3),
    "redeemedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "upward_user_voucher_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "upward_user_voucher_uuid_key" ON "upward_user_voucher"("uuid");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_user_voucher_idempotencyKey_key" ON "upward_user_voucher"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "upward_user_voucher_userId_status_idx" ON "upward_user_voucher"("userId", "status");
CREATE INDEX IF NOT EXISTS "upward_user_voucher_orderId_idx" ON "upward_user_voucher"("orderId");
CREATE INDEX IF NOT EXISTS "upward_user_voucher_packCode_idx" ON "upward_user_voucher"("packCode");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "upward_user_voucher" ADD CONSTRAINT "upward_user_voucher_userId_fkey" FOREIGN KEY ("userId") REFERENCES "upward_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "upward_user_voucher" ADD CONSTRAINT "upward_user_voucher_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "upward_voucher_campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "upward_user_voucher" ADD CONSTRAINT "upward_user_voucher_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "upward_commerce_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
