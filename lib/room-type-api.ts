import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";

export function toNumber(value: unknown) {
  if (value === null || typeof value === "undefined") {
    return null;
  }

  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    return Number(value);
  }

  if (
    typeof value === "object" &&
    value !== null &&
    "toNumber" in value &&
    typeof value.toNumber === "function"
  ) {
    return value.toNumber();
  }

  return Number(value);
}

export function handleRoomTypeMutationError(request: Request, error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "房型名称已存在"
      });
    }

    if (error.code === "P2025") {
      return apiError(request, {
        status: 404,
        code: "ROOM_TYPE_NOT_FOUND",
        message: "房型不存在"
      });
    }

    if (error.code === "P2003") {
      return apiError(request, {
        status: 409,
        code: "RESOURCE_CONFLICT",
        message: "该房型已被房间使用，不能删除"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "房型数据保存失败"
  });
}
