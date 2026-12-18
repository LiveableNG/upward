-- AlterTable
ALTER TABLE "upward_user_property"
ADD COLUMN "residentType" TEXT NOT NULL DEFAULT 'TENANT';

-- AlterTable
ALTER TABLE "upward_tenant_join_request"
ADD COLUMN "residentType" TEXT NOT NULL DEFAULT 'TENANT';
