import { HotelStatus, Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";

export type PlatformHotelWithCounts = Prisma.HotelGetPayload<{
  include: {
    _count: {
      select: {
        employees: true;
        rooms: true;
      };
    };
  };
}>;

export function serializePlatformHotel(hotel: PlatformHotelWithCounts) {
  return {
    id: hotel.id,
    name: hotel.name,
    contactName: hotel.contactName,
    phone: hotel.phone,
    address: hotel.address,
    status: hotel.status,
    planName: hotel.planName,
    expiresAt: hotel.expiresAt?.toISOString() ?? null,
    remark: hotel.remark,
    employeeCount: hotel._count.employees,
    roomCount: hotel._count.rooms,
    createdAt: hotel.createdAt.toISOString(),
    updatedAt: hotel.updatedAt.toISOString()
  };
}

export function normalizeOptionalString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function parseExpiresAt(value?: string | null) {
  if (!value) {
    return null;
  }

  const date = new Date(`${value}T23:59:59`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toHotelStatus(value: "ACTIVE" | "INACTIVE") {
  return value === "ACTIVE" ? HotelStatus.ACTIVE : HotelStatus.INACTIVE;
}

export function handlePlatformHotelMutationError(
  request: Request,
  error: unknown
) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "酒店信息或管理员账号已存在"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "酒店数据保存失败"
  });
}
