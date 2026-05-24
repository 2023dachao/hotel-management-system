import { ReservationsClient } from "@/components/reservations/reservations-client";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import {
  serializeReservation,
  serializeRoomTypeOption,
  type ReservationRoomOption,
  type ReservationRoomTypeOption,
  type ReservationRow
} from "@/lib/reservation-api";

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  const user = await requirePagePermission("reservations.view");

  const [reservations, roomTypes, rooms] = await Promise.all([
    prisma.$queryRaw<ReservationRow[]>`
      SELECT
        rs.reservation_id AS "reservationId",
        rs.reservation_no AS "reservationNo",
        rs.guest_id AS "guestId",
        g.guest_name AS "guestName",
        g.phone AS "phone",
        g.id_card_no AS "idCardNo",
        rs.room_type_id AS "roomTypeId",
        rt.room_type_name AS "roomTypeName",
        rs.room_id AS "roomId",
        r.room_no AS "roomNo",
        rs.expected_check_in_date AS "expectedCheckInDate",
        rs.expected_check_out_date AS "expectedCheckOutDate",
        rs.stay_days AS "stayDays",
        rs.guest_count AS "guestCount",
        rs.source AS "source",
        rs.prepaid_amount AS "prepaidAmount",
        rs.status::text AS "status",
        rs.remark AS "remark",
        rs.created_at AS "createdAt",
        rs.updated_at AS "updatedAt"
      FROM reservations rs
      INNER JOIN guests g ON g.guest_id = rs.guest_id
      INNER JOIN room_types rt ON rt.room_type_id = rs.room_type_id
      LEFT JOIN rooms r ON r.room_id = rs.room_id
      WHERE rs.hotel_id = ${user.hotelId!}::uuid
      ORDER BY
        CASE rs.status
          WHEN 'pending' THEN 0
          WHEN 'checked_in' THEN 1
          WHEN 'no_show' THEN 2
          ELSE 3
        END,
        rs.expected_check_in_date ASC,
        rs.created_at DESC
    `,
    prisma.$queryRaw<ReservationRoomTypeOption[]>`
      SELECT
        room_type_id AS "roomTypeId",
        room_type_name AS "roomTypeName",
        base_price AS "basePrice",
        max_occupancy AS "maxOccupancy"
      FROM room_types
      WHERE hotel_id = ${user.hotelId!}::uuid
        AND status = 'active'
      ORDER BY sort_order ASC, room_type_name ASC
    `,
    prisma.$queryRaw<ReservationRoomOption[]>`
      SELECT
        r.room_id AS "roomId",
        r.room_no AS "roomNo",
        r.room_type_id AS "roomTypeId",
        rt.room_type_name AS "roomTypeName",
        r.floor AS "floor",
        r.status::text AS "status"
      FROM rooms r
      INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
      WHERE r.hotel_id = ${user.hotelId!}::uuid
      ORDER BY r.sort_order ASC, r.room_no ASC
    `
  ]);

  return (
    <ReservationsClient
      initialReservations={reservations.map(serializeReservation)}
      roomTypes={roomTypes.map(serializeRoomTypeOption)}
      rooms={rooms}
    />
  );
}
