-- AlterTable
ALTER TABLE "Food" ADD COLUMN "sourceId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Food_sourceId_key" ON "Food"("sourceId");

-- CreateIndex
CREATE INDEX "Food_region_idx" ON "Food"("region");

