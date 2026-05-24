import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type {
  GuestCheckInHistoryRow,
  GuestDetailRow,
  GuestReservationHistoryRow,
  GuestSummaryRow
} from "@/lib/guest-api";

type QueryClient = Prisma.TransactionClient | typeof prisma;

export async function listGuestSummaries(
  hotelId: string,
  client: QueryClient = prisma
) {
  return client.$queryRaw<GuestSummaryRow[]>`
    SELECT
      g.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      g.gender::text AS "gender",
      g.member_level AS "memberLevel",
      g.source AS "source",
      g.remark AS "remark",
      (
        SELECT COUNT(*)::int
        FROM check_ins ci
        WHERE ci.guest_id = g.guest_id
          AND ci.hotel_id = ${hotelId}::uuid
      ) AS "checkInCount",
      (
        SELECT COUNT(*)::int
        FROM reservations rs
        WHERE rs.guest_id = g.guest_id
          AND rs.hotel_id = ${hotelId}::uuid
      ) AS "reservationCount",
      (
        SELECT COALESCE(SUM(co.paid_amount), 0)
        FROM check_outs co
        WHERE co.guest_id = g.guest_id
          AND co.hotel_id = ${hotelId}::uuid
      ) AS "totalConsumption",
      (
        SELECT MAX(ci.check_in_at)
        FROM check_ins ci
        WHERE ci.guest_id = g.guest_id
          AND ci.hotel_id = ${hotelId}::uuid
      ) AS "lastCheckInAt",
      g.created_at AS "createdAt",
      g.updated_at AS "updatedAt"
    FROM guests g
    WHERE g.hotel_id = ${hotelId}::uuid
    ORDER BY g.updated_at DESC, g.created_at DESC
  `;
}

export async function getGuestDetail(
  guestId: string,
  hotelId: string,
  client: QueryClient = prisma
) {
  const rows = await client.$queryRaw<GuestDetailRow[]>`
    SELECT
      g.guest_id AS "guestId",
      g.guest_name AS "guestName",
      g.phone AS "phone",
      g.id_card_no AS "idCardNo",
      g.gender::text AS "gender",
      g.member_level AS "memberLevel",
      g.source AS "source",
      g.remark AS "remark",
      (
        SELECT COUNT(*)::int
        FROM check_ins ci
        WHERE ci.guest_id = g.guest_id
          AND ci.hotel_id = ${hotelId}::uuid
      ) AS "checkInCount",
      (
        SELECT COUNT(*)::int
        FROM reservations rs
        WHERE rs.guest_id = g.guest_id
          AND rs.hotel_id = ${hotelId}::uuid
      ) AS "reservationCount",
      (
        SELECT COALESCE(SUM(co.paid_amount), 0)
        FROM check_outs co
        WHERE co.guest_id = g.guest_id
          AND co.hotel_id = ${hotelId}::uuid
      ) AS "totalConsumption",
      (
        SELECT MAX(ci.check_in_at)
        FROM check_ins ci
        WHERE ci.guest_id = g.guest_id
          AND ci.hotel_id = ${hotelId}::uuid
      ) AS "lastCheckInAt",
      g.created_at AS "createdAt",
      g.updated_at AS "updatedAt"
    FROM guests g
    WHERE g.guest_id = ${guestId}::uuid
      AND g.hotel_id = ${hotelId}::uuid
    LIMIT 1
  `;

  return rows[0] ?? null;
}

export async function listGuestCheckInHistory(
  guestId: string,
  hotelId: string,
  client: QueryClient = prisma
) {
  return client.$queryRaw<GuestCheckInHistoryRow[]>`
    SELECT
      ci.check_in_id AS "checkInId",
      ci.check_in_no AS "checkInNo",
      r.room_no AS "roomNo",
      rt.room_type_name AS "roomTypeName",
      ci.check_in_at AS "checkInAt",
      ci.expected_check_out_at AS "expectedCheckOutAt",
      ci.actual_check_out_at AS "actualCheckOutAt",
      ci.stay_days AS "stayDays",
      ci.room_fee_amount AS "roomFeeAmount",
      ci.deposit_amount AS "depositAmount",
      ci.status::text AS "status",
      co.paid_amount AS "paidAmount"
    FROM check_ins ci
    INNER JOIN rooms r ON r.room_id = ci.room_id
    INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
    LEFT JOIN check_outs co ON co.check_in_id = ci.check_in_id
    WHERE ci.guest_id = ${guestId}::uuid
      AND ci.hotel_id = ${hotelId}::uuid
    ORDER BY ci.check_in_at DESC, ci.created_at DESC
  `;
}

export async function listGuestReservationHistory(
  guestId: string,
  hotelId: string,
  client: QueryClient = prisma
) {
  return client.$queryRaw<GuestReservationHistoryRow[]>`
    SELECT
      rs.reservation_id AS "reservationId",
      rs.reservation_no AS "reservationNo",
      rt.room_type_name AS "roomTypeName",
      r.room_no AS "roomNo",
      rs.expected_check_in_date AS "expectedCheckInDate",
      rs.expected_check_out_date AS "expectedCheckOutDate",
      rs.stay_days AS "stayDays",
      rs.guest_count AS "guestCount",
      rs.source AS "source",
      rs.prepaid_amount AS "prepaidAmount",
      rs.status::text AS "status",
      rs.created_at AS "createdAt"
    FROM reservations rs
    INNER JOIN room_types rt ON rt.room_type_id = rs.room_type_id
    LEFT JOIN rooms r ON r.room_id = rs.room_id
    WHERE rs.guest_id = ${guestId}::uuid
      AND rs.hotel_id = ${hotelId}::uuid
    ORDER BY rs.expected_check_in_date DESC, rs.created_at DESC
  `;
}
