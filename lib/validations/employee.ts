import { z } from "zod";

export const employeeStatusValues = ["ACTIVE", "INACTIVE"] as const;

const passwordSchema = z
  .string()
  .min(8, "密码至少 8 位")
  .max(72, "密码不能超过 72 位");

export const employeeCreateSchema = z.object({
  employeeName: z
    .string()
    .trim()
    .min(1, "请输入员工姓名")
    .max(50, "员工姓名不能超过 50 个字符"),
  loginName: z
    .string()
    .trim()
    .min(3, "登录账号至少 3 位")
    .max(50, "登录账号不能超过 50 个字符")
    .regex(/^[A-Za-z0-9._-]+$/, "登录账号只能包含字母、数字、点、下划线和中横线"),
  password: passwordSchema,
  phone: z
    .string()
    .trim()
    .max(30, "手机号不能超过 30 个字符")
    .optional()
    .or(z.literal("")),
  position: z
    .string()
    .trim()
    .max(50, "岗位不能超过 50 个字符")
    .optional()
    .or(z.literal("")),
  roleId: z.string().uuid("请选择有效角色"),
  status: z.enum(employeeStatusValues),
  remark: z
    .string()
    .trim()
    .max(500, "备注不能超过 500 个字符")
    .optional()
    .or(z.literal(""))
});

export const employeeUpdateSchema = employeeCreateSchema.omit({
  password: true
});

export const employeeStatusSchema = z.object({
  status: z.enum(employeeStatusValues)
});

export const employeePasswordResetSchema = z.object({
  password: passwordSchema
});

export type EmployeeCreateFormValues = z.infer<typeof employeeCreateSchema>;
export type EmployeeUpdateFormValues = z.infer<typeof employeeUpdateSchema>;
export type EmployeeStatusValue = (typeof employeeStatusValues)[number];
