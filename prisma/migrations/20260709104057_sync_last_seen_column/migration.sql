-- Reconciles migration history with a column that was previously applied
-- directly to the database (via `prisma db push`) without a migration file.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
