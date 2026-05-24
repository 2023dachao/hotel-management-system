import { z } from "zod";

export const loginSchema = z.object({
  loginName: z
    .string()
    .min(1, "请输入账号")
    .max(50, "账号不能超过 50 个字符"),
  password: z
    .string()
    .min(1, "请输入密码")
    .max(100, "密码不能超过 100 个字符"),
  rememberMe: z.boolean().optional().default(true)
});
