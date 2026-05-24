import {
  Prisma,
  RoomCleanStatus,
  RoomOperationalStatus,
  RoomStatus
} from "@prisma/client";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  calculateSettlement,
  CheckOutAlreadyCompletedError,
  createCheckOutNo,
  handleCheckOutMutationError,
  serializeCheckOutCandidate,
  serializeCheckOutHistory,
  type CheckOutCandidateRow,
  type CheckOutHistoryRow
} from "@/lib/check-out-api";
import { createFinanceTransaction } from "@/lib/finance-api";
import { logUserOperation } from "@/lib/operation-log";
import { requireApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { checkOutSchema } from "@/lib/validations/check-out";

type QueryClient = Prisma.TransactionClient | typeof prisma;

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "check-outs.view", "没有查看退房权限");

  if (permissionError) {
    return permissionError;
  }

  const [activeCheckIns, history] = await Promise.all([
    listActiveCheckIns(prisma, user.hotelId!),
    listCheckOutHistory(prisma, user.hotelId!)
  ]);

  return apiSuccess(request, {
    activeCheckIns: activeCheckIns.map(serializeCheckOutCandidate),
    history: history.map(serializeCheckOutHistory)
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return unauthorized(request);
  }

  const permissionError = requireApiPermission(request, user, "check-outs.create", "没有办理退房权限");

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = checkOutSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(request, parsed.error);
  }

  const now = new Date();
  const checkOutId = crypto.randomUUID();
  const checkOutNo = createCheckOutNo(now);
  const actualCheckOutAt = new Date(parsed.data.actualCheckOutAt);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const activeRows = await getActiveCheckInForUpdate(
        tx,
        parsed.data.checkInId,
        user.hotelId!
      );
      const activeCheckIn = activeRows[0];

      if (!activeCheckIn) {
        throw new CheckOutAlreadyCompletedError();
      }

      const settlement = calculateSettlement({
        depositAmount: Number(activeCheckIn.depositAmount),
        extraConsumptionAmount: parsed.data.extraConsumptionAmount,
        damageCompensationAmount: parsed.data.damageCompensationAmount
      });
      const depositDeductionAmount = Math.min(
        Number(activeCheckIn.depositAmount),
        settlement.deductionAmount
      );

      await tx.$executeRaw`
        INSERT INTO check_outs (
          check_out_id,
          hotel_id,
          check_out_no,
          check_in_id,
          room_id,
          guest_id,
          actual_check_out_at,
          receivable_amount,
          paid_amount,
          refund_amount,
          supplement_amount,
          extra_consumption_amount,
          damage_compensation_amount,
          deduction_amount,
          deposit_refund_amount,
          remark,
          created_by,
          created_at,
          updated_at
        )
        VALUES (
          ${checkOutId}::uuid,
          ${user.hotelId!}::uuid,
          ${checkOutNo},
          ${activeCheckIn.checkInId}::uuid,
          ${activeCheckIn.roomId}::uuid,
          ${activeCheckIn.guestId}::uuid,
          ${actualCheckOutAt},
          ${settlement.deductionAmount},
          ${settlement.supplementAmount},
          ${settlement.refundAmount},
          ${settlement.supplementAmount},
          ${parsed.data.extraConsumptionAmount},
          ${parsed.data.damageCompensationAmount},
          ${settlement.deductionAmount},
          ${settlement.depositRefundAmount},
          ${parsed.data.remark || null},
          ${user.employeeId}::uuid,
          ${now},
          ${now}
        )
      `;

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "DEPOSIT_DEDUCTION",
        incomeAmount: depositDeductionAmount,
        isRevenue: false,
        paymentMethod: parsed.data.paymentMethod,
        roomId: activeCheckIn.roomId,
        guestId: activeCheckIn.guestId,
        checkInId: activeCheckIn.checkInId,
        checkOutId,
        remark: parsed.data.remark || "押金扣款",
        createdById: user.employeeId,
        createdAt: now
      });

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "EXTRA_CONSUMPTION",
        incomeAmount: parsed.data.extraConsumptionAmount,
        isRevenue: true,
        paymentMethod: parsed.data.paymentMethod,
        roomId: activeCheckIn.roomId,
        guestId: activeCheckIn.guestId,
        checkInId: activeCheckIn.checkInId,
        checkOutId,
        remark: parsed.data.remark || "额外消费收入",
        createdById: user.employeeId,
        createdAt: now
      });

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "DAMAGE_COMPENSATION",
        incomeAmount: parsed.data.damageCompensationAmount,
        isRevenue: true,
        paymentMethod: parsed.data.paymentMethod,
        roomId: activeCheckIn.roomId,
        guestId: activeCheckIn.guestId,
        checkInId: activeCheckIn.checkInId,
        checkOutId,
        remark: parsed.data.remark || "损坏赔偿收入",
        createdById: user.employeeId,
        createdAt: now
      });

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "DEPOSIT_REFUNDED",
        expenseAmount: settlement.depositRefundAmount,
        isRevenue: false,
        paymentMethod: parsed.data.paymentMethod,
        roomId: activeCheckIn.roomId,
        guestId: activeCheckIn.guestId,
        checkInId: activeCheckIn.checkInId,
        checkOutId,
        remark: parsed.data.remark || "押金退还",
        createdById: user.employeeId,
        createdAt: now
      });

      await createFinanceTransaction(tx, {
        hotelId: user.hotelId!,
        businessType: "SUPPLEMENT",
        incomeAmount: settlement.supplementAmount,
        isRevenue: false,
        paymentMethod: parsed.data.paymentMethod,
        roomId: activeCheckIn.roomId,
        guestId: activeCheckIn.guestId,
        checkInId: activeCheckIn.checkInId,
        checkOutId,
        remark: parsed.data.remark || "补收金额",
        createdById: user.employeeId,
        createdAt: now
      });

      await tx.$executeRaw`
        UPDATE check_ins
        SET
          status = 'checked_out'::check_in_status,
          actual_check_out_at = ${actualCheckOutAt},
          updated_at = ${now}
        WHERE check_in_id = ${activeCheckIn.checkInId}::uuid
          AND hotel_id = ${user.hotelId!}::uuid
          AND status = 'active'
      `;

      await tx.room.update({
        where: {
          roomId: activeCheckIn.roomId
        },
        data: {
          status: RoomStatus.VACANT_DIRTY,
          operationalStatus: RoomOperationalStatus.ACTIVE,
          cleanStatus: RoomCleanStatus.DIRTY
        }
      });

      const checkOut = await getCheckOutById(tx, checkOutId, user.hotelId!);

      await logUserOperation(tx, request, user, {
        moduleCode: "check-outs",
        operationType: "CHECK_OUT",
        operationObject: checkOut.checkOutNo,
        operationContent: `办理退房：房间 ${checkOut.roomNo}，客户 ${checkOut.guestName}，应扣 ${settlement.deductionAmount}，实退押金 ${settlement.depositRefundAmount}，补收 ${settlement.supplementAmount}`
      });

      return checkOut;
    });

    return apiSuccess(request, serializeCheckOutHistory(created), {
      status: 201
    });
  } catch (error) {
    return handleCheckOutMutationError(request, error);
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

async function listActiveCheckIns(client: QueryClient, hotelId: string) {
  return client.$queryRaw<CheckOutCandidateRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      ci.room_id AS "roomId",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.deposit_amount AS "depositAmount",
      ci.guest_count AS "guestCount",
      ci.remark AS "remark"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = ci.guest_id
    WHERE ci.hotel_id = ${hotelId}::uuid
      AND ci.status = 'active'
    ORDER BY ci.check_in_at DESC, ci.created_at DESC
  `;
}

async function getActiveCheckInForUpdate(
  client: QueryClient,
  checkInId: string,
  hotelId: string
) {
  return client.$queryRaw<CheckOutCandidateRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      ci.room_id AS "roomId",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.deposit_amount AS "depositAmount",
      ci.guest_count AS "guestCount",
      ci.remark AS "remark"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = ci.guest_id
    WHERE ci.check_in_id = ${checkInId}::uuid
      AND ci.hotel_id = ${hotelId}::uuid
      AND ci.status = 'active'
    FOR UPDATE OF ci
  `;
}

async function listCheckOutHistory(client: QueryClient, hotelId: string) {
  return client.$queryRaw<CheckOutHistoryRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      ci.room_id AS "roomId",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.deposit_amount AS "depositAmount",
      ci.guest_count AS "guestCount",
      ci.remark AS "remark",
      co.check_out_id AS "checkOutId",
      co.check_out_no AS "checkOutNo",
      co.actual_check_out_at AS "actualCheckOutAt",
      co.receivable_amount AS "receivableAmount",
      co.paid_amount AS "paidAmount",
      co.refund_amount AS "refundAmount",
      co.supplement_amount AS "supplementAmount",
      co.extra_consumption_amount AS "extraConsumptionAmount",
      co.damage_compensation_amount AS "damageCompensationAmount",
      co.deduction_amount AS "deductionAmount",
      co.deposit_refund_amount AS "depositRefundAmount",
      co.remark AS "checkOutRemark",
      co.created_at AS "createdAt"
    FROM check_outs co
    INNER JOIN check_ins ci ON ci.check_in_id = co.check_in_id
    INNER JOIN rooms r ON r.room_id = co.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = co.guest_id
    WHERE co.hotel_id = ${hotelId}::uuid
    ORDER BY co.actual_check_out_at DESC, co.created_at DESC
    LIMIT 100
  `;
}

async function getCheckOutById(
  client: QueryClient,
  checkOutId: string,
  hotelId: string
) {
  const rows = await client.$queryRaw<CheckOutHistoryRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      ci.room_id AS "roomId",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.deposit_amount AS "depositAmount",
      ci.guest_count AS "guestCount",
      ci.remark AS "remark",
      co.check_out_id AS "checkOutId",
      co.check_out_no AS "checkOutNo",
      co.actual_check_out_at AS "actualCheckOutAt",
      co.receivable_amount AS "receivableAmount",
      co.paid_amount AS "paidAmount",
      co.refund_amount AS "refundAmount",
      co.supplement_amount AS "supplementAmount",
      co.extra_consumption_amount AS "extraConsumptionAmount",
      co.damage_compensation_amount AS "damageCompensationAmount",
      co.deduction_amount AS "deductionAmount",
      co.deposit_refund_amount AS "depositRefundAmount",
      co.remark AS "checkOutRemark",
      co.created_at AS "createdAt"
    FROM check_outs co
    INNER JOIN check_ins ci ON ci.check_in_id = co.check_in_id
    INNER JOIN rooms r ON r.room_id = co.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    INNER JOIN guests g ON g.guest_id = co.guest_id
    WHERE co.check_out_id = ${checkOutId}::uuid
      AND co.hotel_id = ${hotelId}::uuid
    LIMIT 1
  `;

  if (!rows[0]) {
    throw new CheckOutAlreadyCompletedError();
  }

  return rows[0];
}
