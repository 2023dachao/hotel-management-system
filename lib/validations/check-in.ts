import { z } from "zod";
import { paymentMethodValues } from "@/lib/validations/finance";

export const guestGenderValues = ["MALE", "FEMALE", "OTHER"] as const;

function isValidDateTime(value: string) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

export const checkInSchema = z
  .object({
    roomId: z.string().uuid("请选择有效房间"),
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
    gender: z.enum(guestGenderValues),
    guestRemark: z
      .string()
      .trim()
      .max(500, "客户备注不能超过 500 个字符")
      .optional()
      .or(z.literal("")),
    checkInAt: z.string().refine(isValidDateTime, "请输入有效入住时间"),
    expectedCheckOutAt: z
      .string()
      .refine(isValidDateTime, "请输入有效预计退房时间"),
    stayDays: z.coerce
      .number({ invalid_type_error: "请输入有效入住天数" })
      .int("入住天数必须是整数")
      .min(1, "入住天数不能小于 1")
      .max(365, "入住天数不能大于 365"),
    depositAmount: z.coerce
      .number({ invalid_type_error: "请输入有效押金" })
      .min(0, "押金不能小于 0"),
    paymentMethod: z.enum(paymentMethodValues),
    roomFeeAmount: z.coerce
      .number({ invalid_type_error: "请输入有效房费" })
      .min(0, "房费不能小于 0"),
    guestCount: z.coerce
      .number({ invalid_type_error: "请输入有效入住人数" })
      .int("入住人数必须是整数")
      .min(1, "入住人数不能小于 1")
      .max(20, "入住人数不能大于 20"),
    remark: z
      .string()
      .trim()
      .max(500, "入住备注不能超过 500 个字符")
      .optional()
      .or(z.literal(""))
  })
  .superRefine((data, ctx) => {
    const checkInAt = new Date(data.checkInAt);
    const expectedCheckOutAt = new Date(data.expectedCheckOutAt);

    if (
      !Number.isNaN(checkInAt.getTime()) &&
      !Number.isNaN(expectedCheckOutAt.getTime()) &&
      expectedCheckOutAt <= checkInAt
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expectedCheckOutAt"],
        message: "预计退房时间必须晚于入住时间"
      });
    }
  });

export type CheckInFormValues = z.infer<typeof checkInSchema>;
export type GuestGenderValue = CheckInFormValues["gender"];
