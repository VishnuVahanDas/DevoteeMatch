-- AlterTable
ALTER TABLE "User" ADD COLUMN     "messagingDisabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "messagingDisabledAt" TIMESTAMP(3),
ADD COLUMN     "messagingDisabledReason" TEXT;
