import { Prisma, RoomTypeStatus } from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  handleRoomTypeMutationError,
  toNumber
} from "@/lib/room-type-api";
import {
  roomTypeSchema,
  roomTypeUpdateSchema
} from "@/lib/validations/room-type";

type RoomTypeRow = {
  roomTypeId: string;
  roomTypeName: string;
  basePrice: unknown;
  maxOccupancy: number;
  bedType: string | null;
  areaSqm: unknown | null;
  remark: string | null;
  status: string;
  roomCount: number;
  updatedAt: Date;
};

const roomTypeIdSchema = z.string().uuid();

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "room-types.view", "没有查看房型权限");

  if (permissionError) {
    return permissionError;
  }

  const rows = await listRoomTypes(user.hotelId!);

  return apiSuccess(request, {
    items: rows.map(serializeRoomType)
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "room-types.create", "没有新增房型权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = roomTypeSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const sortOrder = await prisma.roomType.count({
      where: {
        hotelId: user.hotelId!
      }
    });
    const roomType = await prisma.roomType.create({
      data: {
        hotelId: user.hotelId!,
        roomTypeName: parsed.data.roomTypeName,
        basePrice: parsed.data.basePrice,
        maxOccupancy: parsed.data.maxOccupancy,
        bedType: parsed.data.bedType || null,
        areaSqm: parsed.data.areaSqm ?? null,
        breakfastPolicy: "none",
        status: parsed.data.isActive
          ? RoomTypeStatus.ACTIVE
          : RoomTypeStatus.INACTIVE,
        sortOrder: (sortOrder + 1) * 10,
        createdById: user.employeeId
      }
    });

    await updateRoomTypeRemark(
      roomType.roomTypeId,
      user.hotelId!,
      parsed.data.remark || null
    );

    const row = await getRoomTypeRow(roomType.roomTypeId, user.hotelId!);

    await logUserOperation(prisma, request, user, {
      moduleCode: "room-types",
      operationType: "CREATE",
      operationObject: roomType.roomTypeName,
      operationContent: `新增房型：${roomType.roomTypeName}`
    });

    return apiSuccess(request, serializeRoomType(row), {
      status: 201
    });
  } catch (error) {
    return handleRoomTypeMutationError(request, error);
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "room-types.update", "没有修改房型权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = roomTypeUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  try {
    const existingRoomType = await prisma.roomType.findFirst({
      where: {
        roomTypeId: parsed.data.roomTypeId,
        hotelId: user.hotelId!
      },
      select: {
        roomTypeId: true
      }
    });

    if (!existingRoomType) {
      return apiError(request, {
        status: 404,
        code: "ROOM_TYPE_NOT_FOUND",
        message: "房型不存在"
      });
    }

    const roomType = await prisma.roomType.update({
      where: {
        roomTypeId: parsed.data.roomTypeId
      },
      data: {
        roomTypeName: parsed.data.roomTypeName,
        basePrice: parsed.data.basePrice,
        maxOccupancy: parsed.data.maxOccupancy,
        bedType: parsed.data.bedType || null,
        areaSqm: parsed.data.areaSqm ?? null,
        status: parsed.data.isActive
          ? RoomTypeStatus.ACTIVE
          : RoomTypeStatus.INACTIVE
      }
    });

    await updateRoomTypeRemark(
      roomType.roomTypeId,
      user.hotelId!,
      parsed.data.remark || null
    );

    const row = await getRoomTypeRow(roomType.roomTypeId, user.hotelId!);

    await logUserOperation(prisma, request, user, {
      moduleCode: "room-types",
      operationType: "UPDATE",
      operationObject: roomType.roomTypeName,
      operationContent: `编辑房型：${roomType.roomTypeName}`
    });

    return apiSuccess(request, serializeRoomType(row));
  } catch (error) {
    return handleRoomTypeMutationError(request, error);
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "room-types.delete", "没有删除房型权限");

  if (permissionError) {
    return permissionError;
  }

  const requestUrl = new URL(request.url);
  const roomTypeId = requestUrl.searchParams.get("roomTypeId");
  const parsed = roomTypeIdSchema.safeParse(roomTypeId);

  if (!parsed.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "房型 ID 不合法"
    });
  }

  const roomCount = await prisma.room.count({
    where: {
      roomTypeId: parsed.data,
      hotelId: user.hotelId!
    }
  });

  if (roomCount > 0) {
    return apiError(request, {
      status: 409,
      code: "ROOM_TYPE_IN_USE",
      message: "该房型已被房间使用，不能删除"
    });
  }

  try {
    const roomType = await getRoomTypeRow(parsed.data, user.hotelId!);

    await prisma.roomType.delete({
      where: {
        roomTypeId: parsed.data
      }
    });

    await logUserOperation(prisma, request, user, {
      moduleCode: "room-types",
      operationType: "DELETE",
      operationObject: roomType.roomTypeName,
      operationContent: `删除房型：${roomType.roomTypeName}`
    });

    return apiSuccess(request, {
      roomTypeId: parsed.data,
      deleted: true
    });
  } catch (error) {
    return handleRoomTypeMutationError(request, error);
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

async function listRoomTypes(hotelId: string) {
  return prisma.$queryRaw<RoomTypeRow[]>`
    SELECT
      rt.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      rt.base_price AS "basePrice",
      rt.max_occupancy AS "maxOccupancy",
      rt.bed_type AS "bedType",
      rt.area_sqm AS "areaSqm",
      rt.remark AS "remark",
      rt.status::text AS "status",
      COUNT(r.room_id)::int AS "roomCount",
      rt.updated_at AS "updatedAt"
    FROM room_types rt
    LEFT JOIN rooms r ON r.room_type_id = rt.room_type_id
    WHERE rt.hotel_id = ${hotelId}::uuid
    GROUP BY
      rt.room_type_id,
      rt.room_type_name,
      rt.base_price,
      rt.max_occupancy,
      rt.bed_type,
      rt.area_sqm,
      rt.remark,
      rt.status,
      rt.sort_order,
      rt.updated_at
    ORDER BY rt.sort_order ASC, rt.room_type_name ASC
  `;
}

async function getRoomTypeRow(roomTypeId: string, hotelId: string) {
  const rows = await prisma.$queryRaw<RoomTypeRow[]>`
    SELECT
      rt.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      rt.base_price AS "basePrice",
      rt.max_occupancy AS "maxOccupancy",
      rt.bed_type AS "bedType",
      rt.area_sqm AS "areaSqm",
      rt.remark AS "remark",
      rt.status::text AS "status",
      COUNT(r.room_id)::int AS "roomCount",
      rt.updated_at AS "updatedAt"
    FROM room_types rt
    LEFT JOIN rooms r ON r.room_type_id = rt.room_type_id
    WHERE rt.room_type_id = ${roomTypeId}::uuid
      AND rt.hotel_id = ${hotelId}::uuid
    GROUP BY
      rt.room_type_id,
      rt.room_type_name,
      rt.base_price,
      rt.max_occupancy,
      rt.bed_type,
      rt.area_sqm,
      rt.remark,
      rt.status,
      rt.updated_at
    LIMIT 1
  `;

  if (!rows[0]) {
    throw new Prisma.PrismaClientKnownRequestError("Room type not found", {
      code: "P2025",
      clientVersion: Prisma.prismaVersion.client
    });
  }

  return rows[0];
}

async function updateRoomTypeRemark(
  roomTypeId: string,
  hotelId: string,
  remark: string | null
) {
  await prisma.$executeRaw`
    UPDATE room_types
    SET remark = ${remark}
    WHERE room_type_id = ${roomTypeId}::uuid
      AND hotel_id = ${hotelId}::uuid
  `;
}

function serializeRoomType(row: RoomTypeRow) {
  return {
    roomTypeId: row.roomTypeId,
    roomTypeName: row.roomTypeName,
    basePrice: toNumber(row.basePrice) ?? 0,
    maxOccupancy: row.maxOccupancy,
    bedType: row.bedType,
    areaSqm: toNumber(row.areaSqm),
    remark: row.remark,
    isActive: row.status === "active",
    roomCount: row.roomCount,
    updatedAt: row.updatedAt.toISOString()
  };
}
