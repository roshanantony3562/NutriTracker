-- AlterTable
ALTER TABLE "MealLogItem" ADD COLUMN "clientKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "MealLogItem_clientKey_key" ON "MealLogItem"("clientKey");

