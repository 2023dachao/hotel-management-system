import { EmployeeStatus, RoleStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  handleEmployeeMutationError,
  normalizeOptionalString,
  serializeEmployee,
  serializeRoleOption
} from "@/lib/employee-api";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { employeeCreateSchema } from "@/lib/validations/employee";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "employees.view",
    "没有查看员工权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const [employees, roles] = await Promise.all([
    listEmployees(user.hotelId!),
    prisma.role.findMany({
      where: {
        status: RoleStatus.ACTIVE
      },
      orderBy: {
        roleName: "asc"
      },
      select: {
        roleId: true,
        roleName: true,
        description: true
      }
    })
  ]);

  return apiSuccess(request, {
    items: employees.map(serializeEmployee),
    roles: roles.map(serializeRoleOption)
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "employees.create",
    "没有新增员工权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = employeeCreateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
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

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);

    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.employee.create({
        data: {
          hotelId: user.hotelId!,
          employeeName: parsed.data.employeeName,
          loginName: parsed.data.loginName,
          phone: normalizeOptionalString(parsed.data.phone),
          position: normalizeOptionalString(parsed.data.position),
          passwordHash,
          status: parsed.data.status as EmployeeStatus,
          remark: normalizeOptionalString(parsed.data.remark),
          passwordResetRequired: true
        }
      });

      await tx.employeeRole.create({
        data: {
          employeeId: created.employeeId,
          roleId: parsed.data.roleId
        }
      });

      const employee = await tx.employee.findUniqueOrThrow({
        where: {
          employeeId: created.employeeId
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
        operationType: "CREATE",
        operationObject: employee.loginName,
        operationContent: `新增员工：${employee.employeeName} / ${employee.loginName}`
      });

      return employee;
    });

    return apiSuccess(request, serializeEmployee(employee), {
      status: 201
    });
  } catch (error) {
    return handleEmployeeMutationError(request, error);
  }
}

async function listEmployees(hotelId: string) {
  return prisma.employee.findMany({
    where: {
      hotelId
    },
    orderBy: [
      {
        createdAt: "desc"
      }
    ],
    include: {
      employeeRoles: {
        include: {
          role: true
        }
      }
    }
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
