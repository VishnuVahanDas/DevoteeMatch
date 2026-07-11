-- CreateEnum
CREATE TYPE "SuggestionStatus" AS ENUM ('ACTIVE', 'VIEWED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('PROFILE_SUGGESTION');

-- CreateTable
CREATE TABLE "ProfileSuggestion" (
    "id" TEXT NOT NULL,
    "suggestedToUserId" TEXT NOT NULL,
    "suggestedProfileId" TEXT NOT NULL,
    "suggestedByAdminId" TEXT NOT NULL,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewedAt" TIMESTAMP(3),

    CONSTRAINT "ProfileSuggestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "relatedId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProfileSuggestion_suggestedToUserId_status_idx" ON "ProfileSuggestion"("suggestedToUserId", "status");

-- CreateIndex
CREATE INDEX "ProfileSuggestion_suggestedProfileId_idx" ON "ProfileSuggestion"("suggestedProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "ProfileSuggestion_suggestedToUserId_suggestedProfileId_key" ON "ProfileSuggestion"("suggestedToUserId", "suggestedProfileId");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProfileSuggestion" ADD CONSTRAINT "ProfileSuggestion_suggestedToUserId_fkey" FOREIGN KEY ("suggestedToUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileSuggestion" ADD CONSTRAINT "ProfileSuggestion_suggestedProfileId_fkey" FOREIGN KEY ("suggestedProfileId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileSuggestion" ADD CONSTRAINT "ProfileSuggestion_suggestedByAdminId_fkey" FOREIGN KEY ("suggestedByAdminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
