import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";

export type EmployeeWithRoles = Prisma.EmployeeGetPayload<{
  include: {
    employeeRoles: {
      include: {
        role: true;
      };
    };
  };
}>;

export type RoleOption = {
  roleId: string;
  roleName: string;
  description: string | null;
};

export function serializeEmployee(employee: EmployeeWithRoles) {
  const status: "ACTIVE" | "INACTIVE" =
    employee.status === "ACTIVE" ? "ACTIVE" : "INACTIVE";

  const roles = employee.employeeRoles
    .map((employeeRole) => ({
      roleId: employeeRole.role.roleId,
      roleName: employeeRole.role.roleName
    }))
    .sort((a, b) => a.roleName.localeCompare(b.roleName, "zh-CN"));

  return {
    employeeId: employee.employeeId,
    employeeName: employee.employeeName,
    loginName: employee.loginName,
    phone: employee.phone,
    position: employee.position,
    status,
    remark: employee.remark,
    roles,
    roleId: roles[0]?.roleId ?? "",
    roleName: roles[0]?.roleName ?? "",
    passwordResetRequired: employee.passwordResetRequired,
    lastLoginAt: employee.lastLoginAt?.toISOString() ?? null,
    createdAt: employee.createdAt.toISOString(),
    updatedAt: employee.updatedAt.toISOString()
  };
}

export function serializeRoleOption(role: RoleOption) {
  return {
    roleId: role.roleId,
    roleName: role.roleName,
    description: role.description
  };
}

export function handleEmployeeMutationError(request: Request, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "登录账号或手机号已存在"
      });
    }

    if (error.code === "P2003") {
      return apiError(request, {
        status: 409,
        code: "RESOURCE_CONFLICT",
        message: "员工角色不存在或已失效"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "员工数据保存失败"
  });
}

export function normalizeOptionalString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
