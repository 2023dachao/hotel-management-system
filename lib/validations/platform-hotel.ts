import { z } from "zod";

export const hotelStatusValues = ["ACTIVE", "INACTIVE"] as const;

const optionalText = z
  .string()
  .trim()
  .max(500, "内容不能超过 500 个字符")
  .optional()
  .or(z.literal(""));

export const platformHotelCreateSchema = z
  .object({
    name: z.string().trim().min(1, "请输入酒店名称").max(120),
    contactName: z.string().trim().max(50).optional().or(z.literal("")),
    phone: z.string().trim().max(30).optional().or(z.literal("")),
    address: optionalText,
    status: z.enum(hotelStatusValues).default("ACTIVE"),
    planName: z.string().trim().min(1, "请输入套餐版本").max(50),
    expiresAt: z.string().optional().or(z.literal("")),
    remark: optionalText,
    createAdmin: z.boolean().default(false),
    adminEmployeeName: z.string().trim().max(50).optional().or(z.literal("")),
    adminLoginName: z.string().trim().max(50).optional().or(z.literal("")),
    adminPassword: z.string().max(72).optional().or(z.literal(""))
  })
  .superRefine((data, ctx) => {
    if (!data.createAdmin) {
      return;
    }

    if (!data.adminEmployeeName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["adminEmployeeName"],
        message: "请输入默认管理员姓名"
      });
    }

    if (!data.adminLoginName?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["adminLoginName"],
        message: "请输入默认管理员账号"
      });
    }

    if (!data.adminPassword || data.adminPassword.length < 8) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["adminPassword"],
        message: "默认管理员密码至少 8 位"
      });
    }
  });

export const platformHotelUpdateSchema = z.object({
  name: z.string().trim().min(1, "请输入酒店名称").max(120),
  contactName: z.string().trim().max(50).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  address: optionalText,
  status: z.enum(hotelStatusValues),
  planName: z.string().trim().min(1, "请输入套餐版本").max(50),
  expiresAt: z.string().optional().or(z.literal("")),
  remark: optionalText
});

export const platformHotelStatusSchema = z.object({
  status: z.enum(hotelStatusValues)
});

export type PlatformHotelCreateValues = z.infer<
  typeof platformHotelCreateSchema
>;
export type PlatformHotelUpdateValues = z.infer<
  typeof platformHotelUpdateSchema
>;
