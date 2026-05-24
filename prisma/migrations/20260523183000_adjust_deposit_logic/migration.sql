-- Extend finance business types for deposit and revenue separation.
ALTER TYPE "finance_business_type" ADD VALUE IF NOT EXISTS 'room_fee_income';
ALTER TYPE "finance_business_type" ADD VALUE IF NOT EXISTS 'deposit_collected';
ALTER TYPE "finance_business_type" ADD VALUE IF NOT EXISTS 'deposit_refunded';
ALTER TYPE "finance_business_type" ADD VALUE IF NOT EXISTS 'deposit_deduction';
ALTER TYPE "finance_business_type" ADD VALUE IF NOT EXISTS 'damage_compensation';
ALTER TYPE "finance_business_type" ADD VALUE IF NOT EXISTS 'extra_consumption';

-- Store the checkout settlement details required by the new deposit flow.
ALTER TABLE "check_outs"
  ADD COLUMN IF NOT EXISTS "extra_consumption_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "damage_compensation_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deduction_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deposit_refund_amount" DECIMAL(12, 2) NOT NULL DEFAULT 0;

-- Mark true operating revenue separately from deposit/prepayment cash movement.
ALTER TABLE "finance_transactions"
  ADD COLUMN IF NOT EXISTS "is_revenue" BOOLEAN NOT NULL DEFAULT false;

UPDATE "finance_transactions"
SET "is_revenue" = true
WHERE "business_type" IN ('check_out_settlement', 'supplement');
