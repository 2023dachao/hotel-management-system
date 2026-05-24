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
const roomUpdateSchema = roomSchema.extend({
  roomId: roomIdSchema
});

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "rooms.view", "没有查看房间权限");

  if (permissionError) {
    return permissionError;
  }

  const rooms = await prisma.room.findMany({
    where: {
      hotelId: user.hotelId!
    },
    orderBy: [
      {
        sortOrder: "asc"
      },
      {
        roomNo: "asc"
      }
    ],
    include: {
      roomType: true
    }
  });

  return apiSuccess(request, {
    items: rooms.map(serializeRoom)
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "rooms.create", "没有新增房间权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = roomSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const roomTypeAvailable = await isRoomTypeAvailable(
    parsed.data.roomTypeId,
    user.hotelId!
  );

  if (!roomTypeAvailable) {
    return roomTypeNotFound(request);
  }

  const status = parsed.data.status as RoomStatus;
  const legacyStatus = getRoomLegacyStatus(status);

  try {
    const room = await prisma.room.create({
      data: {
        roomNo: parsed.data.roomNo,
        hotelId: user.hotelId!,
        roomTypeId: parsed.data.roomTypeId,
        floor: parsed.data.floor || null,
        status,
        operationalStatus: legacyStatus.operationalStatus,
        cleanStatus: legacyStatus.cleanStatus,
        remark: parsed.data.remark || null,
        sortOrder: getRoomSortOrder(parsed.data.roomNo),
        createdById: user.employeeId
      },
      include: {
        roomType: true
      }
    });

    await logUserOperation(prisma, request, user, {
      moduleCode: "rooms",
      operationType: "CREATE",
      operationObject: room.roomNo,
      operationContent: `新增房间：${room.roomNo}`
    });

    return apiSuccess(request, serializeRoom(room), {
      status: 201
    });
  } catch (error) {
    return handleRoomMutationError(request, error);
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "rooms.update", "没有修改房间权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = roomUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const roomTypeAvailable = await isRoomTypeAvailable(
    parsed.data.roomTypeId,
    user.hotelId!
  );

  if (!roomTypeAvailable) {
    return roomTypeNotFound(request);
  }

  const status = parsed.data.status as RoomStatus;
  const legacyStatus = getRoomLegacyStatus(status);

  try {
    const existingRoom = await prisma.room.findFirst({
      where: {
        roomId: parsed.data.roomId,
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
        roomId: parsed.data.roomId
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

    return apiSuccess(request, serializeRoom(room));
  } catch (error) {
    return handleRoomMutationError(request, error);
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "rooms.delete", "没有删除房间权限");

  if (permissionError) {
    return permissionError;
  }

  const roomId = await getRoomIdForDelete(request);
  const parsed = roomIdSchema.safeParse(roomId);

  if (!parsed.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "房间 ID 不合法"
    });
  }

  try {
    const room = await prisma.room.findUnique({
      where: {
        roomId: parsed.data
      },
      select: {
        roomNo: true,
        hotelId: true
      }
    });

    if (!room || room.hotelId !== user.hotelId!) {
      return apiError(request, {
        status: 404,
        code: "ROOM_NOT_FOUND",
        message: "房间不存在"
      });
    }

    await prisma.room.delete({
      where: {
        roomId: parsed.data
      }
    });

    await logUserOperation(prisma, request, user, {
      moduleCode: "rooms",
      operationType: "DELETE",
      operationObject: room?.roomNo ?? parsed.data,
      operationContent: `删除房间：${room?.roomNo ?? parsed.data}`
    });

    return apiSuccess(request, {
      roomId: parsed.data,
      deleted: true
    });
  } catch (error) {
    return handleRoomMutationError(request, error);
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

function roomTypeNotFound(request: Request) {
  return apiError(request, {
    status: 404,
    code: "ROOM_TYPE_NOT_FOUND",
    message: "房型不存在或已停用"
  });
}

async function isRoomTypeAvailable(roomTypeId: string, hotelId: string) {
  const roomType = await prisma.roomType.findFirst({
    where: {
      roomTypeId,
      hotelId,
      status: RoomTypeStatus.ACTIVE
    },
    select: {
      roomTypeId: true
    }
  });

  return Boolean(roomType);
}

async function getRoomIdForDelete(request: Request) {
  const requestUrl = new URL(request.url);
  const roomIdFromQuery = requestUrl.searchParams.get("roomId");

  if (roomIdFromQuery) {
    return roomIdFromQuery;
  }

  const body = await request.json().catch(() => null);
  return typeof body?.roomId === "string" ? body.roomId : null;
}

function serializeRoom(
  room: Awaited<ReturnType<typeof prisma.room.findFirstOrThrow>> & {
    roomType: {
      roomTypeName: string;
    };
  }
) {
  return {
    roomId: room.roomId,
    roomNo: room.roomNo,
    roomTypeId: room.roomTypeId,
    roomTypeName: room.roomType.roomTypeName,
    floor: room.floor,
    status: room.status,
    remark: room.remark,
    updatedAt: room.updatedAt.toISOString()
  };
}
