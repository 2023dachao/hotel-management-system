-- CreateEnum
CREATE TYPE "reservation_status" AS ENUM ('pending', 'checked_in', 'cancelled', 'no_show');

-- AlterTable
ALTER TABLE "check_ins"
ADD COLUMN "reservation_id" UUID;

-- CreateTable
CREATE TABLE "reservations" (
    "reservation_id" UUID NOT NULL,
    "reservation_no" VARCHAR(40) NOT NULL,
    "guest_id" UUID NOT NULL,
    "room_type_id" UUID NOT NULL,
    "room_id" UUID,
    "expected_check_in_date" DATE NOT NULL,
    "expected_check_out_date" DATE NOT NULL,
    "stay_days" INTEGER NOT NULL,
    "guest_count" INTEGER NOT NULL DEFAULT 1,
    "source" VARCHAR(30) NOT NULL,
    "prepaid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "reservation_status" NOT NULL DEFAULT 'pending',
    "remark" TEXT,
    "checked_in_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "no_show_at" TIMESTAMPTZ(6),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("reservation_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reservations_reservation_no_key" ON "reservations"("reservation_no");

-- CreateIndex
CREATE UNIQUE INDEX "check_ins_reservation_id_key" ON "check_ins"("reservation_id");

-- CreateIndex
CREATE INDEX "reservations_status_expected_check_in_date_idx" ON "reservations"("status", "expected_check_in_date");

-- CreateIndex
CREATE INDEX "reservations_room_id_expected_check_in_date_expected_check_out_date_idx" ON "reservations"("room_id", "expected_check_in_date", "expected_check_out_date");

-- CreateIndex
CREATE INDEX "reservations_room_type_id_idx" ON "reservations"("room_type_id");

-- CreateIndex
CREATE INDEX "reservations_guest_id_idx" ON "reservations"("guest_id");

-- CreateIndex
CREATE INDEX "reservations_created_at_idx" ON "reservations"("created_at");

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("reservation_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("guest_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("room_type_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("room_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;
