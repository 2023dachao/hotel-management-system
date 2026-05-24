import { z } from "zod";

export const paymentMethodValues = [
  "CASH",
  "WECHAT",
  "ALIPAY",
  "BANK_CARD",
  "OTHER"
] as const;

export const financeBusinessTypeValues = [
  "CHECK_IN_DEPOSIT",
  "CHECK_OUT_SETTLEMENT",
  "RESERVATION_PREPAY",
  "REFUND",
  "SUPPLEMENT",
  "ROOM_FEE_INCOME",
  "DEPOSIT_COLLECTED",
  "DEPOSIT_REFUNDED",
  "DEPOSIT_DEDUCTION",
  "DAMAGE_COMPENSATION",
  "EXTRA_CONSUMPTION"
] as const;

export const financeQuerySchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  paymentMethod: z.enum(paymentMethodValues).optional().or(z.literal("")),
  businessType: z.enum(financeBusinessTypeValues).optional().or(z.literal(""))
});

export type PaymentMethodValue = (typeof paymentMethodValues)[number];
export type FinanceBusinessTypeValue = (typeof financeBusinessTypeValues)[number];
