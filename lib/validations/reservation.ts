import { z } from "zod";
import { paymentMethodValues } from "@/lib/validations/finance";

export const reservationSourceValues = [
  "WALK_IN",
  "PHONE",
  "WECHAT",
  "MEITUAN",
  "CTRIP",
  "DOUYIN"
] as const;

export const reservationStatusValues = [
  "PENDING",
  "CHECKED_IN",
  "CANCELLED",
  "NO_SHOW"
] as const;

function isValidDate(value: string) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

const reservationBaseSchema = z.object({
  guestName: z
    .string()
    .trim()
    .min(1, "请输入客户姓名")
    .max(50, "客户姓名不能超过 50 个字符"),
  phone: z
    .string()
    .trim()
    .min(1, "请输入手机号")
    .max(30, "手机号不能超过 30 个字符"),
  idCardNo: z
    .string()
    .trim()
    .min(1, "请输入身份证号")
    .max(30, "身份证号不能超过 30 个字符"),
  roomTypeId: z.string().uuid("请选择有效房型"),
  roomId: z.string().uuid("请选择有效房间").optional().or(z.literal("")),
  expectedCheckInDate: z.string().refine(isValidDate, "请选择有效预计入住日期"),
  expectedCheckOutDate: z.string().refine(isValidDate, "请选择有效预计退房日期"),
  stayDays: z.coerce
    .number({ invalid_type_error: "请输入有效入住天数" })
    .int("入住天数必须是整数")
    .min(1, "入住天数不能小于 1")
    .max(365, "入住天数不能大于 365"),
  guestCount: z.coerce
    .number({ invalid_type_error: "请输入有效预订人数" })
    .int("预订人数必须是整数")
    .min(1, "预订人数不能小于 1")
    .max(20, "预订人数不能大于 20"),
  source: z.enum(reservationSourceValues),
  prepaidAmount: z.coerce
    .number({ invalid_type_error: "请输入有效预付金额" })
    .min(0, "预付金额不能小于 0"),
  paymentMethod: z.enum(paymentMethodValues),
  remark: z
    .string()
    .trim()
    .max(500, "备注不能超过 500 个字符")
    .optional()
    .or(z.literal(""))
});

function refineReservationDates<T extends z.infer<typeof reservationBaseSchema>>(
  data: T,
  ctx: z.RefinementCtx
) {
  const checkInDate = new Date(data.expectedCheckInDate);
  const checkOutDate = new Date(data.expectedCheckOutDate);

  if (
    !Number.isNaN(checkInDate.getTime()) &&
    !Number.isNaN(checkOutDate.getTime()) &&
    checkOutDate <= checkInDate
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["expectedCheckOutDate"],
      message: "预计退房日期必须晚于预计入住日期"
    });
  }
}

export const reservationSchema =
  reservationBaseSchema.superRefine(refineReservationDates);

export const reservationUpdateSchema = reservationBaseSchema
  .extend({
    reservationId: z.string().uuid("预订 ID 不合法")
  })
  .superRefine(refineReservationDates);

export const reservationActionSchema = z.object({
  reservationId: z.string().uuid("预订 ID 不合法"),
  action: z.enum(["cancel", "checkIn"]),
  roomId: z.string().uuid("请选择有效房间").optional()
});

export type ReservationFormValues = z.infer<typeof reservationSchema>;
export type ReservationSourceValue = ReservationFormValues["source"];
