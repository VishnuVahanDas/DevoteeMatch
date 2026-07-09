-- CreateTable
CREATE TABLE "SavedProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "savedProfileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SavedProfile_savedProfileId_idx" ON "SavedProfile"("savedProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedProfile_userId_savedProfileId_key" ON "SavedProfile"("userId", "savedProfileId");

-- AddForeignKey
ALTER TABLE "SavedProfile" ADD CONSTRAINT "SavedProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedProfile" ADD CONSTRAINT "SavedProfile_savedProfileId_fkey" FOREIGN KEY ("savedProfileId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
