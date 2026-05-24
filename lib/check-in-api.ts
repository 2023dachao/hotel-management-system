import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";
import { toNumber } from "@/lib/room-type-api";

export type CheckInRow = {
  checkInId: string;
  checkInNo: string;
  roomId: string;
  roomNo: string;
  roomTypeName: string;
  guestId: string;
  guestName: string;
  phone: string | null;
  idCardNo: string | null;
  gender: string;
  guestRemark: string | null;
  checkInAt: Date;
  expectedCheckOutAt: Date;
  stayDays: number;
  depositAmount: unknown;
  roomFeeAmount: unknown;
  guestCount: number;
  remark: string | null;
  status: string;
  createdAt: Date;
};

export class CheckInRoomUnavailableError extends Error {
  constructor() {
    super("Room is not available for check-in.");
    this.name = "CheckInRoomUnavailableError";
  }
}

export function createCheckInNo(now = new Date()) {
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

  return `CI${datePart}${timePart}${randomPart}`;
}

export function serializeCheckIn(row: CheckInRow) {
  return {
    checkInId: row.checkInId,
    checkInNo: row.checkInNo,
    roomId: row.roomId,
    roomNo: row.roomNo,
    roomTypeName: row.roomTypeName,
    guestId: row.guestId,
    guestName: row.guestName,
    phone: row.phone,
    idCardNo: row.idCardNo,
    gender: row.gender.toUpperCase(),
    guestRemark: row.guestRemark,
    checkInAt: row.checkInAt.toISOString(),
    expectedCheckOutAt: row.expectedCheckOutAt.toISOString(),
    stayDays: row.stayDays,
    depositAmount: toNumber(row.depositAmount) ?? 0,
    roomFeeAmount: toNumber(row.roomFeeAmount) ?? 0,
    guestCount: row.guestCount,
    remark: row.remark,
    status: row.status.toUpperCase(),
    createdAt: row.createdAt.toISOString()
  };
}

export function handleCheckInMutationError(request: Request, error: unknown) {
  if (error instanceof CheckInRoomUnavailableError) {
    return apiError(request, {
      status: 409,
      code: "ROOM_NOT_AVAILABLE",
      message: "该房间已入住或不是空净状态，不能重复办理入住"
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "入住记录或客户证件信息已存在"
      });
    }

    if (error.code === "P2003") {
      return apiError(request, {
        status: 409,
        code: "RESOURCE_CONFLICT",
        message: "入住数据存在无效关联，请刷新后重试"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "办理入住失败"
  });
}
