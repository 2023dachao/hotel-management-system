-- CreateEnum
CREATE TYPE "guest_gender" AS ENUM ('male', 'female', 'other');

-- CreateEnum
CREATE TYPE "check_in_status" AS ENUM ('active', 'checked_out', 'cancelled');

-- CreateTable
CREATE TABLE "guests" (
    "guest_id" UUID NOT NULL,
    "guest_name" VARCHAR(50) NOT NULL,
    "phone" VARCHAR(30),
    "id_card_no" VARCHAR(30),
    "gender" "guest_gender" NOT NULL DEFAULT 'other',
    "remark" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "guests_pkey" PRIMARY KEY ("guest_id")
);

-- CreateTable
CREATE TABLE "check_ins" (
    "check_in_id" UUID NOT NULL,
    "check_in_no" VARCHAR(40) NOT NULL,
    "room_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "check_in_at" TIMESTAMPTZ(6) NOT NULL,
    "expected_check_out_at" TIMESTAMPTZ(6) NOT NULL,
    "actual_check_out_at" TIMESTAMPTZ(6),
    "stay_days" INTEGER NOT NULL,
    "deposit_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "room_fee_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "guest_count" INTEGER NOT NULL DEFAULT 1,
    "status" "check_in_status" NOT NULL DEFAULT 'active',
    "remark" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "check_ins_pkey" PRIMARY KEY ("check_in_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "guests_phone_key" ON "guests"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "guests_id_card_no_key" ON "guests"("id_card_no");

-- CreateIndex
CREATE INDEX "guests_guest_name_idx" ON "guests"("guest_name");

-- CreateIndex
CREATE UNIQUE INDEX "check_ins_check_in_no_key" ON "check_ins"("check_in_no");

-- CreateIndex
CREATE INDEX "check_ins_room_id_idx" ON "check_ins"("room_id");

-- CreateIndex
CREATE INDEX "check_ins_guest_id_idx" ON "check_ins"("guest_id");

-- CreateIndex
CREATE INDEX "check_ins_status_check_in_at_idx" ON "check_ins"("status", "check_in_at");

-- CreateIndex
CREATE INDEX "check_ins_created_at_idx" ON "check_ins"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "check_ins_active_room_unique" ON "check_ins"("room_id") WHERE "status" = 'active';

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("room_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("guest_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;
