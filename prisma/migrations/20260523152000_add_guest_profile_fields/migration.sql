-- AlterTable
ALTER TABLE "guests"
ADD COLUMN "member_level" VARCHAR(30) NOT NULL DEFAULT 'REGULAR',
ADD COLUMN "source" VARCHAR(30) NOT NULL DEFAULT 'WALK_IN';

-- CreateIndex
CREATE INDEX "guests_member_level_idx" ON "guests"("member_level");

-- CreateIndex
CREATE INDEX "guests_source_idx" ON "guests"("source");
