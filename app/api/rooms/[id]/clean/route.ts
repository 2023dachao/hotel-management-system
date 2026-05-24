import {
  RoomCleanStatus,
  RoomOperationalStatus,
  RoomStatus
} from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

const roomIdSchema = z.string().uuid("房间 ID 不合法");

type RouteContext = {
  params: {
    id: string;
  };
};

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return apiError(request, {
      status: 401,
      code: "AUTH_TOKEN_INVALID",
      message: "登录状态无效或已过期"
    });
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "rooms.clean",
    "没有清洁房间权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const roomId = roomIdSchema.safeParse(params.id);

  if (!roomId.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "房间 ID 不合法",
      fields: roomId.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }))
    });
  }

  const updated = await prisma.room.updateMany({
    where: {
      roomId: roomId.data,
      hotelId: user.hotelId!,
      status: RoomStatus.VACANT_DIRTY
    },
    data: {
      status: RoomStatus.VACANT_CLEAN,
      operationalStatus: RoomOperationalStatus.ACTIVE,
      cleanStatus: RoomCleanStatus.CLEAN
    }
  });

  if (updated.count !== 1) {
    return apiError(request, {
      status: 409,
      code: "ROOM_CLEAN_STATE_CONFLICT",
      message: "只有空脏房间可以标记为空净"
    });
  }

  const room = await prisma.room.findUniqueOrThrow({
    where: {
      roomId: roomId.data
    },
    include: {
      roomType: true
    }
  });

  await logUserOperation(prisma, request, user, {
    moduleCode: "rooms",
    operationType: "UPDATE",
    operationObject: room.roomNo,
    operationContent: `房间空脏改为空净：${room.roomNo}`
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
}
