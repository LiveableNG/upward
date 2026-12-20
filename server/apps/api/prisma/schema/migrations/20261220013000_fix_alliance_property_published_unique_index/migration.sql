-- Scope targetPropertyId published uniqueness strictly to whole-property (targetType = 'PROPERTY') listings
-- so multiple distinct UNIT listings under the same property can be published simultaneously.
DROP INDEX IF EXISTS "upward_alliance_listing_targetPropertyId_published_idx";

CREATE UNIQUE INDEX "upward_alliance_listing_targetPropertyId_published_idx"
  ON "upward_alliance_listing"("targetPropertyId")
  WHERE (
    "status" = 'PUBLISHED'::"UpwardAllianceListingStatus"
    AND "targetType" = 'PROPERTY'::"UpwardAllianceTargetType"
    AND "targetPropertyId" IS NOT NULL
  );
