-- Add explicit scheduled delivery dates (YYYY-MM-DD in Africa/Lagos) to delivery zones
ALTER TABLE "upward_commerce_delivery_zone"
ADD COLUMN IF NOT EXISTS "scheduledDeliveryDates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
