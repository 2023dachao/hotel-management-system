import { z } from "zod";
import { paymentMethodValues } from "@/lib/validations/finance";

function isValidDateTime(value: string) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

export const checkOutSchema = z.object({
  checkInId: z.string().uuid("入住记录 ID 不合法"),
  actualCheckOutAt: z.string().refine(isValidDateTime, "请输入有效实际退房时间"),
  extraConsumptionAmount: z.coerce
    .number({ invalid_type_error: "请输入有效额外消费金额" })
    .min(0, "额外消费不能小于 0"),
  damageCompensationAmount: z.coerce
    .number({ invalid_type_error: "请输入有效损坏赔偿金额" })
    .min(0, "损坏赔偿不能小于 0"),
  paymentMethod: z.enum(paymentMethodValues),
  remark: z
    .string()
    .trim()
    .max(500, "备注不能超过 500 个字符")
    .optional()
    .or(z.literal(""))
});

export type CheckOutFormValues = z.infer<typeof checkOutSchema>;
