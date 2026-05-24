import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";

export function getRoomSortOrder(roomNo: string) {
  const numericPart = roomNo.match(/\d+/)?.[0];
  return numericPart ? Number(numericPart) : 0;
}

export function handleRoomMutationError(request: Request, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "房间号已存在"
      });
    }

    if (error.code === "P2025") {
      return apiError(request, {
        status: 404,
        code: "ROOM_NOT_FOUND",
        message: "房间不存在"
      });
    }

    if (error.code === "P2003") {
      return apiError(request, {
        status: 409,
        code: "RESOURCE_CONFLICT",
        message: "房间存在关联数据，不能删除"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "房间数据保存失败"
  });
}
