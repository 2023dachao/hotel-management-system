import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";
import { toNumber } from "@/lib/room-type-api";

export type GuestSummaryRow = {
  guestId: string;
  guestName: string;
  phone: string | null;
  idCardNo: string | null;
  gender: string;
  memberLevel: string;
  source: string;
  remark: string | null;
  checkInCount: number;
  reservationCount: number;
  totalConsumption: unknown;
  lastCheckInAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type GuestDetailRow = GuestSummaryRow;

export type GuestCheckInHistoryRow = {
  checkInId: string;
  checkInNo: string;
  roomNo: string;
  roomTypeName: string;
  checkInAt: Date;
  expectedCheckOutAt: Date;
  actualCheckOutAt: Date | null;
  stayDays: number;
  roomFeeAmount: unknown;
  depositAmount: unknown;
  status: string;
  paidAmount: unknown | null;
};

export type GuestReservationHistoryRow = {
  reservationId: string;
  reservationNo: string;
  roomTypeName: string;
  roomNo: string | null;
  expectedCheckInDate: Date;
  expectedCheckOutDate: Date;
  stayDays: number;
  guestCount: number;
  source: string;
  prepaidAmount: unknown;
  status: string;
  createdAt: Date;
};

export class GuestRelationConflictError extends Error {
  constructor() {
    super("Guest has related check-in or reservation records.");
    this.name = "GuestRelationConflictError";
  }
}

export function serializeGuest(row: GuestSummaryRow) {
  return {
    guestId: row.guestId,
    guestName: row.guestName,
    phone: row.phone,
    idCardNo: row.idCardNo,
    gender: row.gender.toUpperCase(),
    memberLevel: row.memberLevel,
    source: row.source,
    remark: row.remark,
    checkInCount: row.checkInCount,
    reservationCount: row.reservationCount,
    totalConsumption: toNumber(row.totalConsumption) ?? 0,
    lastCheckInAt: row.lastCheckInAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

export function serializeGuestCheckInHistory(row: GuestCheckInHistoryRow) {
  return {
    checkInId: row.checkInId,
    checkInNo: row.checkInNo,
    roomNo: row.roomNo,
    roomTypeName: row.roomTypeName,
    checkInAt: row.checkInAt.toISOString(),
    expectedCheckOutAt: row.expectedCheckOutAt.toISOString(),
    actualCheckOutAt: row.actualCheckOutAt?.toISOString() ?? null,
    stayDays: row.stayDays,
    roomFeeAmount: toNumber(row.roomFeeAmount) ?? 0,
    depositAmount: toNumber(row.depositAmount) ?? 0,
    status: row.status.toUpperCase(),
    paidAmount: toNumber(row.paidAmount) ?? 0
  };
}

export function serializeGuestReservationHistory(row: GuestReservationHistoryRow) {
  return {
    reservationId: row.reservationId,
    reservationNo: row.reservationNo,
    roomTypeName: row.roomTypeName,
    roomNo: row.roomNo,
    expectedCheckInDate: toDateOnly(row.expectedCheckInDate),
    expectedCheckOutDate: toDateOnly(row.expectedCheckOutDate),
    stayDays: row.stayDays,
    guestCount: row.guestCount,
    source: row.source,
    prepaidAmount: toNumber(row.prepaidAmount) ?? 0,
    status: row.status.toUpperCase(),
    createdAt: row.createdAt.toISOString()
  };
}

export function handleGuestMutationError(request: Request, error: unknown) {
  if (error instanceof GuestRelationConflictError) {
    return apiError(request, {
      status: 409,
      code: "GUEST_HAS_RELATIONS",
      message: "该客户已有关联入住或预订记录，不能删除"
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "手机号或身份证号已存在，不能重复创建客户"
      });
    }

    if (error.code === "P2025") {
      return apiError(request, {
        status: 404,
        code: "GUEST_NOT_FOUND",
        message: "客户不存在"
      });
    }

    if (error.code === "P2003") {
      return apiError(request, {
        status: 409,
        code: "RESOURCE_CONFLICT",
        message: "客户数据存在无效关联，请刷新后重试"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "客户数据保存失败"
  });
}

function toDateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}
