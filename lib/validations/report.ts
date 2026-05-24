import { z } from "zod";

export const reportTypeValues = [
  "daily",
  "monthly",
  "check_ins",
  "check_outs",
  "reservations",
  "finance",
  "deposit",
  "customer_consumption",
  "occupancy"
] as const;

export const reportPaymentMethodValues = [
  "CASH",
  "WECHAT",
  "ALIPAY",
  "BANK_CARD",
  "OTHER"
] as const;

export const reportStatusValues = [
  "ACTIVE",
  "CHECKED_OUT",
  "CANCELLED",
  "PENDING",
  "CHECKED_IN",
  "NO_SHOW"
] as const;

export const reportQuerySchema = z.object({
  reportType: z.enum(reportTypeValues).default("daily"),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  roomTypeId: z.string().uuid().optional().or(z.literal("")),
  paymentMethod: z.enum(reportPaymentMethodValues).optional().or(z.literal("")),
  status: z.enum(reportStatusValues).optional().or(z.literal(""))
});

export type ReportType = (typeof reportTypeValues)[number];
export type ReportPaymentMethod = (typeof reportPaymentMethodValues)[number];
export type ReportStatus = (typeof reportStatusValues)[number];
export type ReportQuery = z.infer<typeof reportQuerySchema>;
