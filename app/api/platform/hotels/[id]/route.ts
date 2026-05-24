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
import { platformHotelUpdateSchema } from "@/lib/validations/platform-hotel";

const hotelIdSchema = z.string().uuid("酒店 ID 不合法");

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

  const permissionError = requirePlatformApiPermission(
    request,
    user,
    "platform-hotels.update",
    "没有编辑酒店权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const hotelId = hotelIdSchema.safeParse(params.id);

  if (!hotelId.success) {
    return validationError(request, hotelId.error);
  }

  const body = await request.json().catch(() => null);
  const parsed = platformHotelUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const hotel = await prisma.hotel.update({
      where: {
        id: hotelId.data
      },
      data: {
        name: parsed.data.name,
        contactName: normalizeOptionalString(parsed.data.contactName),
        phone: normalizeOptionalString(parsed.data.phone),
        address: normalizeOptionalString(parsed.data.address),
        status: toHotelStatus(parsed.data.status),
        planName: parsed.data.planName,
        expiresAt: parseExpiresAt(parsed.data.expiresAt),
        remark: normalizeOptionalString(parsed.data.remark)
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

    await logUserOperation(prisma, request, user, {
      moduleCode: "platform-hotels",
      operationType: "UPDATE",
      operationObject: hotel.name,
      operationContent: `编辑酒店：${hotel.name}`
    });

    return apiSuccess(request, serializePlatformHotel(hotel));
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
