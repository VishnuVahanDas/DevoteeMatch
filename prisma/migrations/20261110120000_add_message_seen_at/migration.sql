-- AlterTable
ALTER TABLE "Message" ADD COLUMN "seenAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Message_connectionId_senderId_seenAt_idx" ON "Message"("connectionId", "senderId", "seenAt");
