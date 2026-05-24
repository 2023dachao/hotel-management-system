import { EmployeeStatus } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { serializeEmployee } from "@/lib/employee-api";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { employeeStatusSchema } from "@/lib/validations/employee";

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
    "employees.status",
    "没有启用或禁用员工权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const employeeId = employeeIdSchema.safeParse(params.id);

  if (!employeeId.success) {
    return validationError(request, employeeId.error);
  }

  const body = await request.json().catch(() => null);
  const parsed = employeeStatusSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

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

  const employee = await prisma.employee.update({
    where: {
      employeeId: employeeId.data
    },
    data: {
      status: parsed.data.status as EmployeeStatus
    },
    include: {
      employeeRoles: {
        include: {
          role: true
        }
      }
    }
  });

  await logUserOperation(prisma, request, user, {
    moduleCode: "employees",
    operationType: parsed.data.status === "ACTIVE" ? "ENABLE" : "DISABLE",
    operationObject: employee.loginName,
    operationContent: `${parsed.data.status === "ACTIVE" ? "启用" : "禁用"}员工：${employee.employeeName} / ${employee.loginName}`
  });

  return apiSuccess(request, serializeEmployee(employee));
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
