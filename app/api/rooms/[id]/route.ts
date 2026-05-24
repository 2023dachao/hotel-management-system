import { RoomStatus, RoomTypeStatus } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  getRoomSortOrder,
  handleRoomMutationError
} from "@/lib/room-api";
import { getRoomLegacyStatus } from "@/lib/room-status";
import { roomSchema } from "@/lib/validations/room";

const roomIdSchema = z.string().uuid();

type RouteContext = {
  params: {
    id: string;
  };
};

async function updateRoom(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return apiError(request, {
      status: 401,
      code: "AUTH_TOKEN_INVALID",
      message: "登录状态无效或已过期"
    });
  }

  const permissionError = requireApiPermission(request, user, "rooms.update", "没有修改房间权限");

  if (permissionError) {
    return permissionError;
  }

  const roomId = roomIdSchema.safeParse(params.id);

  if (!roomId.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "房间 ID 不合法"
    });
  }

  const body = await request.json().catch(() => null);
  const parsed = roomSchema.safeParse(body);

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

  const roomType = await prisma.roomType.findFirst({
    where: {
      roomTypeId: parsed.data.roomTypeId,
      hotelId: user.hotelId!,
      status: RoomTypeStatus.ACTIVE
    }
  });

  if (!roomType) {
    return apiError(request, {
      status: 404,
      code: "ROOM_TYPE_NOT_FOUND",
      message: "房型不存在或已停用"
    });
  }

  const status = parsed.data.status as RoomStatus;
  const legacyStatus = getRoomLegacyStatus(status);

  try {
    const existingRoom = await prisma.room.findFirst({
      where: {
        roomId: roomId.data,
        hotelId: user.hotelId!
      },
      select: {
        roomId: true
      }
    });

    if (!existingRoom) {
      return apiError(request, {
        status: 404,
        code: "ROOM_NOT_FOUND",
        message: "房间不存在"
      });
    }

    const room = await prisma.room.update({
      where: {
        roomId: roomId.data
      },
      data: {
        roomNo: parsed.data.roomNo,
        roomTypeId: parsed.data.roomTypeId,
        floor: parsed.data.floor || null,
        status,
        operationalStatus: legacyStatus.operationalStatus,
        cleanStatus: legacyStatus.cleanStatus,
        remark: parsed.data.remark || null,
        sortOrder: getRoomSortOrder(parsed.data.roomNo)
      },
      include: {
        roomType: true
      }
    });

    await logUserOperation(prisma, request, user, {
      moduleCode: "rooms",
      operationType: "UPDATE",
      operationObject: room.roomNo,
      operationContent: `编辑房间：${room.roomNo}`
    });

    return apiSuccess(request, {
      roomId: room.roomId,
      roomNo: room.roomNo,
      roomTypeId: room.roomTypeId,
      roomTypeName: room.roomType.roomTypeName,
      floor: room.floor,
      status: room.status,
      remark: room.remark,
      updatedAt: room.updatedAt.toISOString()
    });
  } catch (error) {
    return handleRoomMutationError(request, error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  return updateRoom(request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return updateRoom(request, context);
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return apiError(request, {
      status: 401,
      code: "AUTH_TOKEN_INVALID",
      message: "登录状态无效或已过期"
    });
  }

  const permissionError = requireApiPermission(request, user, "rooms.delete", "没有删除房间权限");

  if (permissionError) {
    return permissionError;
  }

  const roomId = roomIdSchema.safeParse(params.id);

  if (!roomId.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "房间 ID 不合法"
    });
  }

  try {
    const room = await prisma.room.findFirst({
      where: {
        roomId: roomId.data,
        hotelId: user.hotelId!
      },
      select: {
        roomNo: true
      }
    });

    if (!room) {
      return apiError(request, {
        status: 404,
        code: "ROOM_NOT_FOUND",
        message: "房间不存在"
      });
    }

    await prisma.room.delete({
      where: {
        roomId: roomId.data
      }
    });

    await logUserOperation(prisma, request, user, {
      moduleCode: "rooms",
      operationType: "DELETE",
      operationObject: room?.roomNo ?? roomId.data,
      operationContent: `删除房间：${room?.roomNo ?? roomId.data}`
    });

    return apiSuccess(request, {
      roomId: roomId.data,
      deleted: true
    });
  } catch (error) {
    return handleRoomMutationError(request, error);
  }
}
