import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { requireApiPermission } from "@/lib/permissions";
import { logUserOperation } from "@/lib/operation-log";
import {
  GuestRelationConflictError,
  handleGuestMutationError,
  serializeGuest,
  serializeGuestCheckInHistory,
  serializeGuestReservationHistory
} from "@/lib/guest-api";
import {
  getGuestDetail,
  listGuestCheckInHistory,
  listGuestReservationHistory
} from "@/lib/guest-queries";
import { prisma } from "@/lib/prisma";
import { guestSchema } from "@/lib/validations/guest";

const guestIdSchema = z.string().uuid("客户 ID 不合法");

type RouteContext = {
  params: {
    id: string;
  };
};

export async function GET(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "guests.view", "没有查看客户权限");

  if (permissionError) {
    return permissionError;
  }

  const parsedGuestId = guestIdSchema.safeParse(params.id);

  if (!parsedGuestId.success) {
    return validationError(request, parsedGuestId.error);
  }

  const [guest, checkIns, reservations] = await Promise.all([
    getGuestDetail(parsedGuestId.data, user.hotelId!),
    listGuestCheckInHistory(parsedGuestId.data, user.hotelId!),
    listGuestReservationHistory(parsedGuestId.data, user.hotelId!)
  ]);

  if (!guest) {
    return apiError(request, {
      status: 404,
      code: "GUEST_NOT_FOUND",
      message: "客户不存在"
    });
  }

  return apiSuccess(request, {
    guest: serializeGuest(guest),
    checkIns: checkIns.map(serializeGuestCheckInHistory),
    reservations: reservations.map(serializeGuestReservationHistory)
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "guests.update", "没有修改客户权限");

  if (permissionError) {
    return permissionError;
  }

  const parsedGuestId = guestIdSchema.safeParse(params.id);

  if (!parsedGuestId.success) {
    return validationError(request, parsedGuestId.error);
  }

  const body = await request.json().catch(() => null);
  const parsed = guestSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const existingGuest = await prisma.guest.findFirst({
      where: {
        guestId: parsedGuestId.data,
        hotelId: user.hotelId!
      },
      select: {
        guestId: true
      }
    });

    if (!existingGuest) {
      return apiError(request, {
        status: 404,
        code: "GUEST_NOT_FOUND",
        message: "客户不存在"
      });
    }

    await prisma.guest.update({
      where: {
        guestId: parsedGuestId.data
      },
      data: {
        guestName: parsed.data.guestName,
        phone: normalizeOptionalString(parsed.data.phone),
        idCardNo: normalizeOptionalString(parsed.data.idCardNo),
        gender: parsed.data.gender,
        memberLevel: parsed.data.memberLevel,
        source: parsed.data.source,
        remark: normalizeOptionalString(parsed.data.remark)
      }
    });

    const guest = await getGuestDetail(parsedGuestId.data, user.hotelId!);

    if (!guest) {
      return apiError(request, {
        status: 404,
        code: "GUEST_NOT_FOUND",
        message: "客户不存在"
      });
    }

    await logUserOperation(prisma, request, user, {
      moduleCode: "guests",
      operationType: "UPDATE",
      operationObject: guest.guestName,
      operationContent: `编辑客户：${guest.guestName}`
    });

    return apiSuccess(request, serializeGuest(guest));
  } catch (error) {
    return handleGuestMutationError(request, error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "guests.delete", "没有删除客户权限");

  if (permissionError) {
    return permissionError;
  }

  const parsedGuestId = guestIdSchema.safeParse(params.id);

  if (!parsedGuestId.success) {
    return validationError(request, parsedGuestId.error);
  }

  try {
    const relationCounts = await prisma.guest.findFirstOrThrow({
      where: {
        guestId: parsedGuestId.data,
        hotelId: user.hotelId!
      },
      select: {
        _count: {
          select: {
            checkIns: true,
            reservations: true
          }
        }
      }
    });

    if (
      relationCounts._count.checkIns > 0 ||
      relationCounts._count.reservations > 0
    ) {
      throw new GuestRelationConflictError();
    }

    const guest = await prisma.guest.findFirstOrThrow({
      where: {
        guestId: parsedGuestId.data,
        hotelId: user.hotelId!
      },
      select: {
        guestName: true
      }
    });

    await prisma.guest.delete({
      where: {
        guestId: parsedGuestId.data
      }
    });

    await logUserOperation(prisma, request, user, {
      moduleCode: "guests",
      operationType: "DELETE",
      operationObject: guest.guestName,
      operationContent: `删除客户：${guest.guestName}`
    });

    return apiSuccess(request, {
      guestId: parsedGuestId.data,
      deleted: true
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
