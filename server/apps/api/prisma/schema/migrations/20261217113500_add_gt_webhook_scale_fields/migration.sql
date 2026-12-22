-- AlterTable
ALTER TABLE "upward_company"
ADD COLUMN "externalCompanyId" TEXT,
ADD COLUMN "whitelabelCode" TEXT,
ADD COLUMN "collectRentEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "upward_user_property"
ADD COLUMN "externalRegistrationId" TEXT,
ADD COLUMN "gtSyncStatus" TEXT DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "upward_webhook_log"
ADD COLUMN "idempotencyKey" TEXT,
ADD COLUMN "lockedAt" TIMESTAMP(3),
ADD COLUMN "nextRetryAt" TIMESTAMP(3),
ADD COLUMN "responseBody" JSONB;

-- CreateIndex
CREATE UNIQUE INDEX "upward_company_platformId_externalCompanyId_key" ON "upward_company"("platformId", "externalCompanyId");

-- CreateIndex
CREATE INDEX "upward_user_property_platformId_externalRegistrationId_idx" ON "upward_user_property"("platformId", "externalRegistrationId");

-- CreateIndex
CREATE UNIQUE INDEX "upward_webhook_log_idempotencyKey_key" ON "upward_webhook_log"("idempotencyKey");

-- CreateIndex
CREATE INDEX "upward_webhook_log_direction_status_createdAt_idx" ON "upward_webhook_log"("direction", "status", "createdAt");
