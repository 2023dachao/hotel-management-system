import { z } from "zod";

export const roomTypeSchema = z.object({
  roomTypeName: z
    .string()
    .trim()
    .min(1, "请输入房型名称")
    .max(80, "房型名称不能超过 80 个字符"),
  basePrice: z.coerce
    .number({
      invalid_type_error: "请输入有效基础价格"
    })
    .min(0, "基础价格不能小于 0"),
  maxOccupancy: z.coerce
    .number({
      invalid_type_error: "请输入有效可住人数"
    })
    .int("可住人数必须是整数")
    .min(1, "可住人数不能小于 1")
    .max(10, "可住人数不能大于 10"),
  bedType: z
    .string()
    .trim()
    .max(100, "床型不能超过 100 个字符")
    .optional()
    .or(z.literal("")),
  areaSqm: z.preprocess(
    (value) => {
      if (value === "" || value === null || typeof value === "undefined") {
        return undefined;
      }

      return Number(value);
    },
    z
      .number({
        invalid_type_error: "请输入有效面积"
      })
      .min(0, "面积不能小于 0")
      .optional()
  ),
  remark: z
    .string()
    .trim()
    .max(500, "备注不能超过 500 个字符")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().default(true)
});

export const roomTypeUpdateSchema = roomTypeSchema.extend({
  roomTypeId: z.string().uuid("房型 ID 不合法")
});

export type RoomTypeFormValues = z.infer<typeof roomTypeSchema>;
