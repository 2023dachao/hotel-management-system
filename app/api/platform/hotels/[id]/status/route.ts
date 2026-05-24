import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import {
  handlePlatformHotelMutationError,
  serializePlatformHotel,
  toHotelStatus
} from "@/lib/platform-hotel-api";
import { requirePlatformApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { platformHotelStatusSchema } from "@/lib/validations/platform-hotel";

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
    "platform-hotels.status",
    "没有启用或禁用酒店权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const hotelId = hotelIdSchema.safeParse(params.id);

  if (!hotelId.success) {
    return validationError(request, hotelId.error);
  }

  const body = await request.json().catch(() => null);
  const parsed = platformHotelStatusSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const hotel = await prisma.hotel.update({
      where: {
        id: hotelId.data
      },
      data: {
        status: toHotelStatus(parsed.data.status)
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
      operationType: parsed.data.status === "ACTIVE" ? "ENABLE" : "DISABLE",
      operationObject: hotel.name,
      operationContent: `${parsed.data.status === "ACTIVE" ? "启用" : "禁用"}酒店：${hotel.name}`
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
