import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { requireApiPermission } from "@/lib/permissions";
import { logUserOperation } from "@/lib/operation-log";
import {
  handleGuestMutationError,
  serializeGuest
} from "@/lib/guest-api";
import { listGuestSummaries } from "@/lib/guest-queries";
import { prisma } from "@/lib/prisma";
import { guestSchema } from "@/lib/validations/guest";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "guests.view", "没有查看客户权限");

  if (permissionError) {
    return permissionError;
  }

  const guests = await listGuestSummaries(user.hotelId!);

  return apiSuccess(request, {
    items: guests.map(serializeGuest)
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "guests.create", "没有新增客户权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = guestSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const guest = await prisma.guest.create({
      data: {
        guestName: parsed.data.guestName,
        hotelId: user.hotelId!,
        phone: normalizeOptionalString(parsed.data.phone),
        idCardNo: normalizeOptionalString(parsed.data.idCardNo),
        gender: parsed.data.gender,
        memberLevel: parsed.data.memberLevel,
        source: parsed.data.source,
        remark: normalizeOptionalString(parsed.data.remark)
      }
    });

    const guests = await listGuestSummaries(user.hotelId!);
    const created = guests.find((item) => item.guestId === guest.guestId);

    if (!created) {
      return apiError(request, {
        status: 500,
        code: "INTERNAL_ERROR",
        message: "客户创建成功，但读取客户信息失败"
      });
    }

    await logUserOperation(prisma, request, user, {
      moduleCode: "guests",
      operationType: "CREATE",
      operationObject: created.guestName,
      operationContent: `新增客户：${created.guestName}`
    });

    return apiSuccess(request, serializeGuest(created), {
      status: 201
    });
  } catch (error) {
    return handleGuestMutationError(request, error);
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

function normalizeOptionalString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
