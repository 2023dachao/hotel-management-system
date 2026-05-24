import { EmployeeStatus, RoleStatus } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  handleEmployeeMutationError,
  normalizeOptionalString,
  serializeEmployee
} from "@/lib/employee-api";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { employeeUpdateSchema } from "@/lib/validations/employee";

const employeeIdSchema = z.string().uuid("员工 ID 不合法");

type RouteContext = {
  params: {
    id: string;
  };
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "employees.update",
    "没有修改员工权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const employeeId = employeeIdSchema.safeParse(params.id);

  if (!employeeId.success) {
    return validationError(request, employeeId.error);
  }

  const body = await request.json().catch(() => null);
  const parsed = employeeUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const existing = await prisma.employee.findUnique({
      where: {
        employeeId: employeeId.data
      },
      select: {
        loginName: true,
        hotelId: true
      }
    });

    if (!existing || existing.hotelId !== user.hotelId!) {
      return apiError(request, {
        status: 404,
        code: "EMPLOYEE_NOT_FOUND",
        message: "员工不存在"
      });
    }

    if (existing.loginName === "admin" && parsed.data.status !== "ACTIVE") {
      return apiError(request, {
        status: 409,
        code: "ADMIN_EMPLOYEE_PROTECTED",
        message: "系统管理员账号 admin 不能被禁用"
      });
    }

    const role = await prisma.role.findFirst({
      where: {
        roleId: parsed.data.roleId,
        status: RoleStatus.ACTIVE
      }
    });

    if (!role) {
      return apiError(request, {
        status: 404,
        code: "ROLE_NOT_FOUND",
        message: "角色不存在或已停用"
      });
    }

    const employee = await prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: {
          employeeId: employeeId.data
        },
        data: {
          employeeName: parsed.data.employeeName,
          loginName: parsed.data.loginName,
          phone: normalizeOptionalString(parsed.data.phone),
          position: normalizeOptionalString(parsed.data.position),
          status: parsed.data.status as EmployeeStatus,
          remark: normalizeOptionalString(parsed.data.remark)
        }
      });

      await tx.employeeRole.deleteMany({
        where: {
          employeeId: employeeId.data
        }
      });

      await tx.employeeRole.create({
        data: {
          employeeId: employeeId.data,
          roleId: parsed.data.roleId
        }
      });

      const employee = await tx.employee.findUniqueOrThrow({
        where: {
          employeeId: employeeId.data
        },
        include: {
          employeeRoles: {
            include: {
              role: true
            }
          }
        }
      });

      await logUserOperation(tx, request, user, {
        moduleCode: "employees",
        operationType: "UPDATE",
        operationObject: employee.loginName,
        operationContent: `编辑员工：${employee.employeeName} / ${employee.loginName}`
      });

      return employee;
    });

    return apiSuccess(request, serializeEmployee(employee));
  } catch (error) {
    return handleEmployeeMutationError(request, error);
  }
}

function unauthorized(request: Request) {
  return apiError(request, {
    status: 401,
    code: "AUTH_TOKEN_INVALID",
    message: "登录状态无效或已过期"
  });
}

function validationError(request: Request, error: z.ZodError) {
  return apiError(request, {
    status: 400,
    code: "VALIDATION_ERROR",
    message: "请求参数不合法",
    fields: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message
    }))
  });
}
