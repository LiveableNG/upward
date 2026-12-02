-- Per-estate configurable delivery days of month (e.g. [12, 18, 30] or [17, 28]) with 72h cutoff
ALTER TABLE "upward_commerce_delivery_zone"
  ADD COLUMN IF NOT EXISTS "deliveryDaysOfMonth" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN IF NOT EXISTS "cutoffHoursBeforeDelivery" INTEGER NOT NULL DEFAULT 72;
