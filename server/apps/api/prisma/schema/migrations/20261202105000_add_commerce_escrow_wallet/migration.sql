-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "CommerceWalletLedgerType" AS ENUM (
    'FUND_PAYSTACK',
    'ESCROW_LOCK_FROM_WALLET',
    'ESCROW_LOCK_FROM_PAYSTACK',
    'ESCROW_RELEASE_TO_VENDOR',
    'ESCROW_REFUND_TO_WALLET',
    'ADMIN_ADJUSTMENT'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "OrderItemConfirmationStatus" AS ENUM (
    'PENDING',
    'CONFIRMED',
    'DISPUTED',
    'REFUNDED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable: upward_commerce_order_item
ALTER TABLE "upward_commerce_order_item"
  ADD COLUMN IF NOT EXISTS "escrowAmountKobo" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "confirmationStatus" "OrderItemConfirmationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS "confirmedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "issueReason" VARCHAR(150),
  ADD COLUMN IF NOT EXISTS "issueNotes" TEXT;

-- CreateTable: upward_commerce_wallet
CREATE TABLE IF NOT EXISTS "upward_commerce_wallet" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'NGN',
  "availableBalanceKobo" BIGINT NOT NULL DEFAULT 0,
  "escrowBalanceKobo" BIGINT NOT NULL DEFAULT 0,
  "lifetimeFundedKobo" BIGINT NOT NULL DEFAULT 0,
  "lifetimeSpentKobo" BIGINT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_commerce_wallet_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "upward_commerce_wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "upward_user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_commerce_wallet_uuid_key" ON "upward_commerce_wallet" ("uuid");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_commerce_wallet_userId_key" ON "upward_commerce_wallet" ("userId");
CREATE INDEX IF NOT EXISTS "upward_commerce_wallet_userId_idx" ON "upward_commerce_wallet" ("userId");

-- CreateTable: upward_commerce_wallet_ledger
CREATE TABLE IF NOT EXISTS "upward_commerce_wallet_ledger" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "walletId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "orderId" INTEGER,
  "subOrderId" INTEGER,
  "orderItemId" INTEGER,
  "type" "CommerceWalletLedgerType" NOT NULL,
  "amountKobo" BIGINT NOT NULL,
  "availableAfterKobo" BIGINT NOT NULL,
  "escrowAfterKobo" BIGINT NOT NULL,
  "reference" VARCHAR(120),
  "narration" VARCHAR(255) NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_commerce_wallet_ledger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "upward_commerce_wallet_ledger_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "upward_commerce_wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "upward_commerce_wallet_ledger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "upward_user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "upward_commerce_wallet_ledger_uuid_key" ON "upward_commerce_wallet_ledger" ("uuid");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_commerce_wallet_ledger_reference_key" ON "upward_commerce_wallet_ledger" ("reference");
CREATE INDEX IF NOT EXISTS "upward_commerce_wallet_ledger_walletId_createdAt_idx" ON "upward_commerce_wallet_ledger" ("walletId", "createdAt");
CREATE INDEX IF NOT EXISTS "upward_commerce_wallet_ledger_userId_createdAt_idx" ON "upward_commerce_wallet_ledger" ("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "upward_commerce_wallet_ledger_orderId_idx" ON "upward_commerce_wallet_ledger" ("orderId");
CREATE INDEX IF NOT EXISTS "upward_commerce_wallet_ledger_type_idx" ON "upward_commerce_wallet_ledger" ("type");
