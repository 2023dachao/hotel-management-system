-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('cash', 'wechat', 'alipay', 'bank_card', 'other');

-- CreateEnum
CREATE TYPE "finance_business_type" AS ENUM ('check_in_deposit', 'check_out_settlement', 'reservation_prepay', 'refund', 'supplement');

-- CreateTable
CREATE TABLE "finance_transactions" (
    "finance_transaction_id" UUID NOT NULL,
    "transaction_no" VARCHAR(40) NOT NULL,
    "business_type" "finance_business_type" NOT NULL,
    "income_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "expense_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "payment_method" "payment_method" NOT NULL DEFAULT 'cash',
    "room_id" UUID,
    "guest_id" UUID,
    "check_in_id" UUID,
    "check_out_id" UUID,
    "reservation_id" UUID,
    "remark" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "finance_transactions_pkey" PRIMARY KEY ("finance_transaction_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "finance_transactions_transaction_no_key" ON "finance_transactions"("transaction_no");

-- CreateIndex
CREATE INDEX "finance_transactions_business_type_idx" ON "finance_transactions"("business_type");

-- CreateIndex
CREATE INDEX "finance_transactions_payment_method_idx" ON "finance_transactions"("payment_method");

-- CreateIndex
CREATE INDEX "finance_transactions_created_at_idx" ON "finance_transactions"("created_at");

-- CreateIndex
CREATE INDEX "finance_transactions_room_id_idx" ON "finance_transactions"("room_id");

-- CreateIndex
CREATE INDEX "finance_transactions_guest_id_idx" ON "finance_transactions"("guest_id");

-- CreateIndex
CREATE INDEX "finance_transactions_check_in_id_idx" ON "finance_transactions"("check_in_id");

-- CreateIndex
CREATE INDEX "finance_transactions_check_out_id_idx" ON "finance_transactions"("check_out_id");

-- CreateIndex
CREATE INDEX "finance_transactions_reservation_id_idx" ON "finance_transactions"("reservation_id");

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("room_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("guest_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_check_in_id_fkey" FOREIGN KEY ("check_in_id") REFERENCES "check_ins"("check_in_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_check_out_id_fkey" FOREIGN KEY ("check_out_id") REFERENCES "check_outs"("check_out_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("reservation_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_transactions" ADD CONSTRAINT "finance_transactions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "employees"("employee_id") ON DELETE SET NULL ON UPDATE CASCADE;
