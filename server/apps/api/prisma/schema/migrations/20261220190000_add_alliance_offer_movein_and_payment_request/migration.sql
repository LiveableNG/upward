ALTER TABLE "upward_alliance_offer"
  ADD COLUMN IF NOT EXISTS "moveInDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "tenancyDurationMonths" INTEGER NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS "paymentRequestId" INTEGER;

CREATE INDEX IF NOT EXISTS "upward_alliance_offer_paymentRequestId_idx"
  ON "upward_alliance_offer"("paymentRequestId");
