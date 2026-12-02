-- Persist user's selected estate deliveryZoneTag on Market List items so post-cutoff rollovers keep the estate schedule
ALTER TABLE "upward_market_list_item"
  ADD COLUMN IF NOT EXISTS "deliveryZoneTag" VARCHAR(100);
