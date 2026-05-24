import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { employeePasswordResetSchema } from "@/lib/validations/employee";

const employeeIdSchema = z.string().uuid("员工 ID 不合法");

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "employees.reset-password",
    "没有重置员工密码权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const employeeId = employeeIdSchema.safeParse(params.id);

  if (!employeeId.success) {
    return validationError(request, employeeId.error);
  }

  const body = await request.json().catch(() => null);
  const parsed = employeePasswordResetSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const existing = await prisma.employee.findUnique({
    where: {
      employeeId: employeeId.data
    },
    select: {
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

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  const employee = await prisma.employee.update({
    where: {
      employeeId: employeeId.data
    },
    data: {
      passwordHash,
      passwordResetRequired: false,
      failedLoginCount: 0,
      lockedUntil: null
    },
    select: {
      employeeId: true,
      employeeName: true,
      loginName: true
    }
  });

  await logUserOperation(prisma, request, user, {
    moduleCode: "employees",
    operationType: "RESET_PASSWORD",
    operationObject: employee.loginName,
    operationContent: `重置员工密码：${employee.employeeName} / ${employee.loginName}`
  });

  return apiSuccess(request, {
    employeeId: employee.employeeId,
    passwordReset: true
  });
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
