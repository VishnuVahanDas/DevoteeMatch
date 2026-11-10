-- CreateTable
CREATE TABLE "HiddenProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hiddenProfileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HiddenProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HiddenProfile_hiddenProfileId_idx" ON "HiddenProfile"("hiddenProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "HiddenProfile_userId_hiddenProfileId_key" ON "HiddenProfile"("userId", "hiddenProfileId");

-- AddForeignKey
ALTER TABLE "HiddenProfile" ADD CONSTRAINT "HiddenProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HiddenProfile" ADD CONSTRAINT "HiddenProfile_hiddenProfileId_fkey" FOREIGN KEY ("hiddenProfileId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
