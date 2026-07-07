-- AlterTable
ALTER TABLE "User" ADD COLUMN     "mobile" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_mobile_key" ON "User"("mobile");

