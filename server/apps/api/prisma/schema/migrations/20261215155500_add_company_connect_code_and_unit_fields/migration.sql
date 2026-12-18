-- CreateTable
CREATE TABLE "upward_company_connect_code" (
    "id" SERIAL NOT NULL,
    "uuid" TEXT NOT NULL,
    "companyId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "linkToken" TEXT NOT NULL,
    "label" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "upward_company_connect_code_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "upward_user_property"
ADD COLUMN "blockName" TEXT,
ADD COLUMN "unitName" TEXT,
ADD COLUMN "connectionEntryMethod" TEXT,
ADD COLUMN "connectCodeId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "upward_company_connect_code_uuid_key" ON "upward_company_connect_code"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "upward_company_connect_code_code_key" ON "upward_company_connect_code"("code");

-- CreateIndex
CREATE UNIQUE INDEX "upward_company_connect_code_linkToken_key" ON "upward_company_connect_code"("linkToken");

-- CreateIndex
CREATE INDEX "upward_company_connect_code_companyId_idx" ON "upward_company_connect_code"("companyId");

-- CreateIndex
CREATE INDEX "upward_company_connect_code_code_idx" ON "upward_company_connect_code"("code");

-- CreateIndex
CREATE INDEX "upward_company_connect_code_linkToken_idx" ON "upward_company_connect_code"("linkToken");

-- AddForeignKey
ALTER TABLE "upward_company_connect_code" ADD CONSTRAINT "upward_company_connect_code_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "upward_company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "upward_user_property" ADD CONSTRAINT "upward_user_property_connectCodeId_fkey" FOREIGN KEY ("connectCodeId") REFERENCES "upward_company_connect_code"("id") ON DELETE SET NULL ON UPDATE CASCADE;
