import { Prisma } from "@prisma/client";
import { apiError } from "@/lib/api-response";
import { toNumber } from "@/lib/room-type-api";

export type CheckOutCandidateRow = {
  checkInId: string;
  checkInNo: string;
  roomId: string;
  roomNo: string;
  roomTypeName: string;
  guestId: string;
  guestName: string;
  phone: string | null;
  checkInAt: Date;
  expectedCheckOutAt: Date;
  stayDays: number;
  roomFeeAmount: unknown;
  depositAmount: unknown;
  guestCount: number;
  remark: string | null;
};

export type CheckOutHistoryRow = CheckOutCandidateRow & {
  checkOutId: string;
  checkOutNo: string;
  actualCheckOutAt: Date;
  receivableAmount: unknown;
  paidAmount: unknown;
  refundAmount: unknown;
  supplementAmount: unknown;
  extraConsumptionAmount: unknown;
  damageCompensationAmount: unknown;
  deductionAmount: unknown;
  depositRefundAmount: unknown;
  checkOutRemark: string | null;
  createdAt: Date;
};

export class CheckOutAlreadyCompletedError extends Error {
  constructor() {
    super("Check-out already completed.");
    this.name = "CheckOutAlreadyCompletedError";
  }
}

export function createCheckOutNo(now = new Date()) {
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

  return `CO${datePart}${timePart}${randomPart}`;
}

export function calculateSettlement(input: {
  depositAmount: number;
  extraConsumptionAmount: number;
  damageCompensationAmount: number;
}) {
  const deductionAmount = roundMoney(
    input.extraConsumptionAmount + input.damageCompensationAmount
  );
  const depositRefundAmount = roundMoney(
    Math.max(input.depositAmount - deductionAmount, 0)
  );
  const supplementAmount = roundMoney(
    Math.max(deductionAmount - input.depositAmount, 0)
  );

  return {
    deductionAmount,
    depositRefundAmount,
    refundAmount: depositRefundAmount,
    supplementAmount
  };
}

export function serializeCheckOutCandidate(row: CheckOutCandidateRow) {
  return {
    checkInId: row.checkInId,
    checkInNo: row.checkInNo,
    roomId: row.roomId,
    roomNo: row.roomNo,
    roomTypeName: row.roomTypeName,
    guestId: row.guestId,
    guestName: row.guestName,
    phone: row.phone,
    checkInAt: row.checkInAt.toISOString(),
    expectedCheckOutAt: row.expectedCheckOutAt.toISOString(),
    stayDays: row.stayDays,
    roomFeeAmount: toNumber(row.roomFeeAmount) ?? 0,
    depositAmount: toNumber(row.depositAmount) ?? 0,
    guestCount: row.guestCount,
    remark: row.remark
  };
}

export function serializeCheckOutHistory(row: CheckOutHistoryRow) {
  return {
    ...serializeCheckOutCandidate(row),
    checkOutId: row.checkOutId,
    checkOutNo: row.checkOutNo,
    actualCheckOutAt: row.actualCheckOutAt.toISOString(),
    receivableAmount: toNumber(row.receivableAmount) ?? 0,
    paidAmount: toNumber(row.paidAmount) ?? 0,
    refundAmount: toNumber(row.refundAmount) ?? 0,
    supplementAmount: toNumber(row.supplementAmount) ?? 0,
    extraConsumptionAmount: toNumber(row.extraConsumptionAmount) ?? 0,
    damageCompensationAmount: toNumber(row.damageCompensationAmount) ?? 0,
    deductionAmount: toNumber(row.deductionAmount) ?? 0,
    depositRefundAmount: toNumber(row.depositRefundAmount) ?? 0,
    checkOutRemark: row.checkOutRemark,
    createdAt: row.createdAt.toISOString()
  };
}

function roundMoney(value: number) {
  return Number(value.toFixed(2));
}

export function handleCheckOutMutationError(request: Request, error: unknown) {
  if (error instanceof CheckOutAlreadyCompletedError) {
    return apiError(request, {
      status: 409,
      code: "CHECK_OUT_ALREADY_COMPLETED",
      message: "该入住记录已退房，不能重复退房"
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return apiError(request, {
        status: 409,
        code: "DUPLICATE_RESOURCE",
        message: "该入住记录已退房，不能重复退房"
      });
    }
  }

  return apiError(request, {
    status: 500,
    code: "INTERNAL_ERROR",
    message: "办理退房失败"
  });
}
