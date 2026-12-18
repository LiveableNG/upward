-- CreateTable
CREATE TABLE "upward_company_property" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "companyId" INTEGER NOT NULL,
    "externalPropertyId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "address" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "upward_company_property_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "upward_user_property"
ADD COLUMN "companyPropertyId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "upward_company_property_uuid_key" ON "upward_company_property"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "upward_company_property_companyId_externalPropertyId_key" ON "upward_company_property"("companyId", "externalPropertyId");

-- CreateIndex
CREATE INDEX "upward_company_property_companyId_idx" ON "upward_company_property"("companyId");

-- AddForeignKey
ALTER TABLE "upward_company_property" ADD CONSTRAINT "upward_company_property_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "upward_company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upward_user_property" ADD CONSTRAINT "upward_user_property_companyPropertyId_fkey" FOREIGN KEY ("companyPropertyId") REFERENCES "upward_company_property"("id") ON DELETE SET NULL ON UPDATE CASCADE;
