import { EmployeeStatus, HotelStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { apiError, apiSuccess } from "@/lib/api-response";
import { AUTH_COOKIE_NAME, createAuthToken, getAuthCookieMaxAge } from "@/lib/auth";
import { getClientIp, safeCreateOperationLog } from "@/lib/operation-log";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validations/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "请求参数不合法",
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }))
    });
  }

  const { loginName, password, rememberMe } = parsed.data;

  const employee = await prisma.employee.findUnique({
    where: { loginName },
    include: {
      hotel: true,
      employeeRoles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: {
                  permission: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!employee) {
    await safeCreateOperationLog(prisma, {
      employeeName: loginName,
      moduleCode: "auth",
      operationType: "LOGIN_FAILED",
      operationObject: loginName,
      operationContent: "登录失败：账号不存在或密码错误",
      ipAddress: getClientIp(request),
      remark: "账号不存在"
    });

    return apiError(request, {
      status: 401,
      code: "AUTH_INVALID_CREDENTIALS",
      message: "账号或密码错误"
    });
  }

  const roles = employee.employeeRoles.map((employeeRole) => ({
    roleId: employeeRole.role.roleId,
    roleName: employeeRole.role.roleName
  }));
  const isSuperAdmin = roles.some((role) => role.roleName === "SUPER_ADMIN");

  if (
    employee.status !== EmployeeStatus.ACTIVE ||
    (!isSuperAdmin &&
      (!employee.hotel || employee.hotel.status !== HotelStatus.ACTIVE))
  ) {
    await safeCreateOperationLog(prisma, {
      hotelId: employee.hotelId,
      employeeId: employee.employeeId,
      employeeName: employee.employeeName,
      employeeRoles: employee.employeeRoles.map(
        (employeeRole) => employeeRole.role.roleName
      ),
      moduleCode: "auth",
      operationType: "LOGIN_FAILED",
      operationObject: employee.loginName,
      operationContent: "登录失败：员工账号已禁用或不可用",
      ipAddress: getClientIp(request),
      remark: employee.status
    });

    return apiError(request, {
      status: 403,
      code: "AUTH_USER_DISABLED",
      message: "员工账号不可用"
    });
  }

  const passwordMatched = await bcrypt.compare(password, employee.passwordHash);

  if (!passwordMatched) {
    await prisma.employee.update({
      where: { employeeId: employee.employeeId },
      data: {
        failedLoginCount: {
          increment: 1
        }
      }
    });

    await safeCreateOperationLog(prisma, {
      hotelId: employee.hotelId,
      employeeId: employee.employeeId,
      employeeName: employee.employeeName,
      employeeRoles: employee.employeeRoles.map(
        (employeeRole) => employeeRole.role.roleName
      ),
      moduleCode: "auth",
      operationType: "LOGIN_FAILED",
      operationObject: employee.loginName,
      operationContent: "登录失败：账号或密码错误",
      ipAddress: getClientIp(request),
      remark: "密码错误"
    });

    return apiError(request, {
      status: 401,
      code: "AUTH_INVALID_CREDENTIALS",
      message: "账号或密码错误"
    });
  }

  const permissions = Array.from(
    new Set(
      employee.employeeRoles.flatMap((employeeRole) =>
        employeeRole.role.rolePermissions.map(
          (rolePermission) => rolePermission.permission.permissionCode
        )
      )
    )
  ).sort();

  const maxAge = getAuthCookieMaxAge(rememberMe);
  let accessToken: string;

  try {
    accessToken = await createAuthToken({
      employeeId: employee.employeeId,
      hotelId: employee.hotelId,
      loginName: employee.loginName,
      role: roles[0]?.roleName ?? null,
      maxAge
    });
  } catch {
    return apiError(request, {
      status: 500,
      code: "INTERNAL_ERROR",
      message: "登录服务配置异常，请检查 JWT_SECRET"
    });
  }

  await prisma.employee.update({
    where: { employeeId: employee.employeeId },
    data: {
      failedLoginCount: 0,
      lastLoginAt: new Date()
    }
  });

  await safeCreateOperationLog(prisma, {
    hotelId: employee.hotelId,
    employeeId: employee.employeeId,
    employeeName: employee.employeeName,
    employeeRoles: employee.employeeRoles.map(
      (employeeRole) => employeeRole.role.roleName
    ),
    moduleCode: "auth",
    operationType: "LOGIN_SUCCESS",
    operationObject: employee.loginName,
    operationContent: "登录成功",
    ipAddress: getClientIp(request)
  });

  const response = apiSuccess(request, {
    expiresIn: maxAge,
    user: {
      employeeId: employee.employeeId,
      hotelId: employee.hotelId,
      hotelName: employee.hotel?.name ?? null,
      employeeName: employee.employeeName,
      loginName: employee.loginName,
      status: employee.status.toLowerCase(),
      role: roles[0]?.roleName ?? null,
      isSuperAdmin,
      roles,
      permissions,
      passwordResetRequired: employee.passwordResetRequired
    }
  });

  response.cookies.set(AUTH_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge
  });

  return response;
}
