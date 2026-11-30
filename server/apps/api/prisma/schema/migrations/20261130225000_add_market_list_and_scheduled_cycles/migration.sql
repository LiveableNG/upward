-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "OfferingFulfillmentMode" AS ENUM ('STANDARD', 'SCHEDULED_CYCLE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable: upward_commerce_vendor
ALTER TABLE "upward_commerce_vendor"
  ADD COLUMN IF NOT EXISTS "fulfillmentMode" "OfferingFulfillmentMode" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN IF NOT EXISTS "deliveryDaysOfMonth" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN IF NOT EXISTS "cutoffHoursBeforeDelivery" INTEGER NOT NULL DEFAULT 72,
  ADD COLUMN IF NOT EXISTS "deliveryScheduleNote" VARCHAR(255);

-- AlterTable: upward_offering
ALTER TABLE "upward_offering"
  ADD COLUMN IF NOT EXISTS "supportsMarketList" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "packSize" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "subcategory" VARCHAR(100);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "upward_offering_supportsMarketList_status_idx"
  ON "upward_offering" ("supportsMarketList", "status");

-- AlterTable: upward_commerce_order
ALTER TABLE "upward_commerce_order"
  ADD COLUMN IF NOT EXISTS "scheduledDeliveryAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deliveryCycleKey" VARCHAR(20);

-- AlterTable: upward_commerce_delivery_zone
ALTER TABLE "upward_commerce_delivery_zone"
  ADD COLUMN IF NOT EXISTS "isEstateScoped" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable: upward_market_list_item
CREATE TABLE IF NOT EXISTS "upward_market_list_item" (
  "id" SERIAL NOT NULL,
  "uuid" TEXT NOT NULL,
  "userId" INTEGER NOT NULL,
  "offeringId" INTEGER NOT NULL,
  "vendorId" INTEGER NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "lockedQuantity" INTEGER NOT NULL DEFAULT 1,
  "lockedUnitPriceKobo" BIGINT NOT NULL,
  "previousUnitPriceKobo" BIGINT,
  "priceChangeDirection" VARCHAR(10),
  "priceChangedAt" TIMESTAMP(3),
  "cycleKey" VARCHAR(20) NOT NULL,
  "cycleDeliveryAt" TIMESTAMP(3) NOT NULL,
  "cycleCutoffAt" TIMESTAMP(3) NOT NULL,
  "lastReminderSentAt" TIMESTAMP(3),
  "lastReminderTier" VARCHAR(30),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "upward_market_list_item_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "upward_market_list_item_userId_fkey" FOREIGN KEY ("userId") REFERENCES "upward_user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "upward_market_list_item_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "upward_offering"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "upward_market_list_item_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "upward_commerce_vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "upward_market_list_item_uuid_key" ON "upward_market_list_item" ("uuid");
CREATE UNIQUE INDEX IF NOT EXISTS "upward_market_list_item_userId_offeringId_key" ON "upward_market_list_item" ("userId", "offeringId");
CREATE INDEX IF NOT EXISTS "upward_market_list_item_userId_idx" ON "upward_market_list_item" ("userId");
CREATE INDEX IF NOT EXISTS "upward_market_list_item_vendorId_cycleKey_idx" ON "upward_market_list_item" ("vendorId", "cycleKey");
CREATE INDEX IF NOT EXISTS "upward_market_list_item_offeringId_idx" ON "upward_market_list_item" ("offeringId");
CREATE INDEX IF NOT EXISTS "upward_market_list_item_cycleCutoffAt_idx" ON "upward_market_list_item" ("cycleCutoffAt");
