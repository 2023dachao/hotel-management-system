-- CreateEnum
CREATE TYPE "room_status" AS ENUM ('vacant_clean', 'vacant_dirty', 'occupied', 'inactive');

-- AlterTable
ALTER TABLE "rooms"
ADD COLUMN "status" "room_status" NOT NULL DEFAULT 'vacant_clean';

-- CreateIndex
CREATE INDEX "rooms_status_idx" ON "rooms"("status");
