import { RoomTypesClient } from "@/components/room-types/room-types-client";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/room-type-api";

export const dynamic = "force-dynamic";

type RoomTypeRow = {
  roomTypeId: string;
  roomTypeName: string;
  basePrice: unknown;
  maxOccupancy: number;
  bedType: string | null;
  areaSqm: unknown | null;
  remark: string | null;
  status: string;
  roomCount: number;
  updatedAt: Date;
};

export default async function RoomTypesPage() {
  const user = await requirePagePermission("room-types.view");

  const roomTypes = await prisma.$queryRaw<RoomTypeRow[]>`
    SELECT
      rt.room_type_id AS "roomTypeId",
      rt.room_type_name AS "roomTypeName",
      rt.base_price AS "basePrice",
      rt.max_occupancy AS "maxOccupancy",
      rt.bed_type AS "bedType",
      rt.area_sqm AS "areaSqm",
      rt.remark AS "remark",
      rt.status::text AS "status",
      COUNT(r.room_id)::int AS "roomCount",
      rt.updated_at AS "updatedAt"
    FROM room_types rt
    LEFT JOIN rooms r ON r.room_type_id = rt.room_type_id
      AND r.hotel_id = ${user.hotelId!}::uuid
    WHERE rt.hotel_id = ${user.hotelId!}::uuid
    GROUP BY
      rt.room_type_id,
      rt.room_type_name,
      rt.base_price,
      rt.max_occupancy,
      rt.bed_type,
      rt.area_sqm,
      rt.remark,
      rt.status,
      rt.sort_order,
      rt.updated_at
    ORDER BY rt.sort_order ASC, rt.room_type_name ASC
  `;

  return (
    <RoomTypesClient
      initialRoomTypes={roomTypes.map((roomType) => ({
        roomTypeId: roomType.roomTypeId,
        roomTypeName: roomType.roomTypeName,
        basePrice: toNumber(roomType.basePrice) ?? 0,
        maxOccupancy: roomType.maxOccupancy,
        bedType: roomType.bedType,
        areaSqm: toNumber(roomType.areaSqm),
        remark: roomType.remark,
        isActive: roomType.status === "active",
        roomCount: roomType.roomCount,
        updatedAt: roomType.updatedAt.toISOString()
      }))}
    />
  );
}
