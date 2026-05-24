import { CheckOutsClient } from "@/components/check-outs/check-outs-client";
import { requirePagePermission } from "@/lib/permissions";
import {
  serializeCheckOutCandidate,
  serializeCheckOutHistory,
  type CheckOutCandidateRow,
  type CheckOutHistoryRow
} from "@/lib/check-out-api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CheckOutsPage() {
  const user = await requirePagePermission("check-outs.view");

  const [activeCheckIns, history] = await Promise.all([
    prisma.$queryRaw<CheckOutCandidateRow[]>`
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
      WHERE ci.hotel_id = ${user.hotelId!}::uuid
        AND ci.status = 'active'
      ORDER BY ci.check_in_at DESC, ci.created_at DESC
    `,
    prisma.$queryRaw<CheckOutHistoryRow[]>`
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
      WHERE co.hotel_id = ${user.hotelId!}::uuid
      ORDER BY co.actual_check_out_at DESC, co.created_at DESC
      LIMIT 100
    `
  ]);

  return (
    <CheckOutsClient
      initialActiveCheckIns={activeCheckIns.map(serializeCheckOutCandidate)}
      initialHistory={history.map(serializeCheckOutHistory)}
    />
  );
}
