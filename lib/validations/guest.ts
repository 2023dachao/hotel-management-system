import { z } from "zod";

export const guestGenderValues = ["MALE", "FEMALE", "OTHER"] as const;

export const guestMemberLevelValues = [
  "REGULAR",
  "SILVER",
  "GOLD",
  "PLATINUM"
] as const;

export const guestSourceValues = [
  "WALK_IN",
  "PHONE",
  "WECHAT",
  "MEITUAN",
  "CTRIP",
  "DOUYIN",
  "OTHER"
] as const;

export const guestSchema = z.object({
  guestName: z
    .string()
    .trim()
    .min(1, "请输入客户姓名")
    .max(50, "客户姓名不能超过 50 个字符"),
  phone: z
    .string()
    .trim()
    .max(30, "手机号不能超过 30 个字符")
    .optional()
    .or(z.literal("")),
  idCardNo: z
    .string()
    .trim()
    .max(30, "身份证号不能超过 30 个字符")
    .optional()
    .or(z.literal("")),
  gender: z.enum(guestGenderValues),
  memberLevel: z.enum(guestMemberLevelValues),
  source: z.enum(guestSourceValues),
  remark: z
    .string()
    .trim()
    .max(500, "备注不能超过 500 个字符")
    .optional()
    .or(z.literal(""))
});

export const guestUpdateSchema = guestSchema.extend({
  guestId: z.string().uuid("客户 ID 不合法")
});

export type GuestFormValues = z.infer<typeof guestSchema>;
export type GuestGenderValue = GuestFormValues["gender"];
export type GuestMemberLevelValue = GuestFormValues["memberLevel"];
export type GuestSourceValue = GuestFormValues["source"];
