import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  buildSettingMutationData,
  normalizeOptionalString,
  serializeHotelSettings
} from "@/lib/settings-api";
import { settingsUpdateSchema } from "@/lib/validations/settings";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "settings.view",
    "没有查看系统设置权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const hotel = await prisma.hotel.findUnique({
    where: {
      id: user.hotelId!
    },
    include: {
      setting: true
    }
  });

  if (!hotel) {
    return apiError(request, {
      status: 404,
      code: "HOTEL_NOT_FOUND",
      message: "酒店不存在"
    });
  }

  return apiSuccess(request, serializeHotelSettings(hotel));
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "settings.update",
    "没有修改系统设置权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = settingsUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.hotel.update({
      where: {
        id: user.hotelId!
      },
      data: {
        name: parsed.data.hotelName,
        address: normalizeOptionalString(parsed.data.address),
        phone: normalizeOptionalString(parsed.data.frontDeskPhone),
        contactName: normalizeOptionalString(parsed.data.contactName)
      }
    });

    const settingData = buildSettingMutationData(parsed.data);

    await tx.hotelSetting.upsert({
      where: {
        hotelId: user.hotelId!
      },
      update: settingData,
      create: {
        hotelId: user.hotelId!,
        ...settingData
      }
    });

    const hotel = await tx.hotel.findUniqueOrThrow({
      where: {
        id: user.hotelId!
      },
      include: {
        setting: true
      }
    });

    await logUserOperation(tx, request, user, {
      moduleCode: "settings",
      operationType: "UPDATE",
      operationObject: hotel.name,
      operationContent: `修改系统设置：${hotel.name}`
    });

    return hotel;
  });

  return apiSuccess(request, serializeHotelSettings(updated));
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
