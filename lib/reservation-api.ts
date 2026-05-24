import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";
import { toNumber } from "@/lib/room-type-api";

export type ReservationRow = {
  reservationId: string;
  reservationNo: string;
  guestId: string;
  guestName: string;
  phone: string | null;
  idCardNo: string | null;
  roomTypeId: string;
  roomTypeName: string;
  roomId: string | null;
  roomNo: string | null;
  expectedCheckInDate: Date;
  expectedCheckOutDate: Date;
  stayDays: number;
  guestCount: number;
  source: string;
  prepaidAmount: unknown;
  status: string;
  remark: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ReservationRoomOption = {
  roomId: string;
  roomNo: string;
  roomTypeId: string;
  roomTypeName: string;
  floor: string | null;
  status: string;
};

export type ReservationRoomTypeOption = {
  roomTypeId: string;
  roomTypeName: string;
  basePrice: unknown;
  maxOccupancy: number;
};

export class ReservationConflictError extends Error {
  constructor() {
    super("Room reservation date conflict.");
    this.name = "ReservationConflictError";
  }
}

export class ReservationStateError extends Error {
  constructor(message = "Reservation state does not allow this operation.") {
    super(message);
    this.name = "ReservationStateError";
  }
}

export class ReservationRoomUnavailableError extends Error {
  constructor() {
    super("Reservation room is unavailable.");
    this.name = "ReservationRoomUnavailableError";
  }
}

export function createReservationNo(now = new Date()) {
  const pad = (value: number) => value.toString().padStart(2, "0");
  const datePart = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join("");
  const timePart = [
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds())
  ].join("");
  const randomPart = crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

  return `RS${datePart}${timePart}${randomPart}`;
}

export function serializeReservation(row: ReservationRow) {
  return {
    reservationId: row.reservationId,
    reservationNo: row.reservationNo,
    guestId: row.guestId,
    guestName: row.guestName,
    phone: row.phone,
    idCardNo: row.idCardNo,
    roomTypeId: row.roomTypeId,
    roomTypeName: row.roomTypeName,
    roomId: row.roomId,
    roomNo: row.roomNo,
    expectedCheckInDate: toDateOnly(row.expectedCheckInDate),
    expectedCheckOutDate: toDateOnly(row.expectedCheckOutDate),
    stayDays: row.stayDays,
    guestCount: row.guestCount,
    source: row.source,
    prepaidAmount: toNumber(row.prepaidAmount) ?? 0,
    status: row.status.toUpperCase(),
    remark: row.remark,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

export function serializeRoomTypeOption(row: ReservationRoomTypeOption) {
  return {
    roomTypeId: row.roomTypeId,
    roomTypeName: row.roomTypeName,
    basePrice: toNumber(row.basePrice) ?? 0,
    maxOccupancy: row.maxOccupancy
  };
}

export function handleReservationMutationError(request: Request, error: unknown) {
  if (error instanceof ReservationConflictError) {
    return apiError(request, {
      status: 409,
      code: "RESERVATION_DATE_CONFLICT",
      message: "该房间在所选日期范围内已有预订，不能重复预订"
    });
  }

  if (error instanceof ReservationRoomUnavailableError) {
    return apiError(request, {
      status: 409,
      code: "ROOM_NOT_AVAILABLE",
      message: "所选房间不可办理入住，请选择空净房间"
    });
  }

  if (error instanceof ReservationStateError) {
    return apiError(request, {
      status: 409,
      code: "RESERVATION_STATE_CONFLICT",
      message: error.message
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "预订单号或客户证件信息已存在"
      });
    }

    if (error.code === "P2003") {
      return apiError(request, {
        status: 409,
        code: "RESOURCE_CONFLICT",
        message: "预订数据存在无效关联，请刷新后重试"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "预订数据保存失败"
  });
}

function toDateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}
