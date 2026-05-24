-- CreateTable
CREATE TABLE "check_outs" (
    "check_out_id" UUID NOT NULL,
    "check_out_no" VARCHAR(40) NOT NULL,
    "check_in_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "guest_id" UUID NOT NULL,
    "actual_check_out_at" TIMESTAMPTZ(6) NOT NULL,
    "receivable_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "refund_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "supplement_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "remark" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "check_outs_pkey" PRIMARY KEY ("check_out_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "check_outs_check_out_no_key" ON "check_outs"("check_out_no");

-- CreateIndex
CREATE UNIQUE INDEX "check_outs_check_in_id_key" ON "check_outs"("check_in_id");

-- CreateIndex
CREATE INDEX "check_outs_room_id_idx" ON "check_outs"("room_id");

-- CreateIndex
CREATE INDEX "check_outs_guest_id_idx" ON "check_outs"("guest_id");

-- CreateIndex
CREATE INDEX "check_outs_actual_check_out_at_idx" ON "check_outs"("actual_check_out_at");

-- CreateIndex
CREATE INDEX "check_outs_created_at_idx" ON "check_outs"("created_at");

-- AddForeignKey
ALTER TABLE "check_outs" ADD CONSTRAINT "check_outs_check_in_id_fkey" FOREIGN KEY ("check_in_id") REFERENCES "check_ins"("check_in_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_outs" ADD CONSTRAINT "check_outs_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("room_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_outs" ADD CONSTRAINT "check_outs_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("guest_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_outs" ADD CONSTRAINT "check_outs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;
