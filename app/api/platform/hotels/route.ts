import { EmployeeStatus, RoleStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import {
  handlePlatformHotelMutationError,
  normalizeOptionalString,
  parseExpiresAt,
  serializePlatformHotel,
  toHotelStatus
} from "@/lib/platform-hotel-api";
import { requirePlatformApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { platformHotelCreateSchema } from "@/lib/validations/platform-hotel";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requirePlatformApiPermission(
    request,
    user,
    "platform-hotels.view",
    "没有查看酒店权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const hotels = await prisma.hotel.findMany({
    orderBy: {
      createdAt: "desc"
    },
    include: {
      _count: {
        select: {
          employees: true,
          rooms: true
        }
      }
    }
  });

  return apiSuccess(request, {
    items: hotels.map(serializePlatformHotel)
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requirePlatformApiPermission(
    request,
    user,
    "platform-hotels.create",
    "没有新增酒店权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = platformHotelCreateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const hotel = await tx.hotel.create({
        data: {
          name: parsed.data.name,
          contactName: normalizeOptionalString(parsed.data.contactName),
          phone: normalizeOptionalString(parsed.data.phone),
          address: normalizeOptionalString(parsed.data.address),
          status: toHotelStatus(parsed.data.status),
          planName: parsed.data.planName,
          expiresAt: parseExpiresAt(parsed.data.expiresAt),
          remark: normalizeOptionalString(parsed.data.remark)
        }
      });

      if (parsed.data.createAdmin) {
        const adminRole = await tx.role.findFirst({
          where: {
            roleName: "系统管理员",
            status: RoleStatus.ACTIVE
          }
        });

        if (!adminRole) {
          throw new Error("Hotel admin role not found.");
        }

        const passwordHash = await bcrypt.hash(parsed.data.adminPassword ?? "", 12);
        const admin = await tx.employee.create({
          data: {
            hotelId: hotel.id,
            employeeName: parsed.data.adminEmployeeName || "系统管理员",
            loginName: parsed.data.adminLoginName ?? "",
            position: "系统管理员",
            passwordHash,
            status: EmployeeStatus.ACTIVE,
            passwordResetRequired: false
          }
        });

        await tx.employeeRole.create({
          data: {
            employeeId: admin.employeeId,
            roleId: adminRole.roleId
          }
        });
      }

      await logUserOperation(tx, request, user, {
        moduleCode: "platform-hotels",
        operationType: "CREATE",
        operationObject: hotel.name,
        operationContent: `新增酒店：${hotel.name}`
      });

      return tx.hotel.findUniqueOrThrow({
        where: {
          id: hotel.id
        },
        include: {
          _count: {
            select: {
              employees: true,
              rooms: true
            }
          }
        }
      });
    });

    return apiSuccess(request, serializePlatformHotel(created), {
      status: 201
    });
  } catch (error) {
    return handlePlatformHotelMutationError(request, error);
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
