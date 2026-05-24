import { RoomStatus } from "@prisma/client";
import { CheckInsClient } from "@/components/check-ins/check-ins-client";
import { serializeCheckIn, type CheckInRow } from "@/lib/check-in-api";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { toNumber } from "@/lib/room-type-api";
import { serializeHotelSettings } from "@/lib/settings-api";

export const dynamic = "force-dynamic";

export default async function CheckInsPage() {
  const user = await requirePagePermission("check-ins.view");

  const [checkIns, availableRooms, hotel] = await Promise.all([
    prisma.$queryRaw<CheckInRow[]>`
      SELECT
        ci.check_in_id AS "checkInId",
        ci.check_in_no AS "checkInNo",
        ci.room_id AS "roomId",
        r.room_no AS "roomNo",
        rt.room_type_name AS "roomTypeName",
        ci.guest_id AS "guestId",
        g.guest_name AS "guestName",
        g.phone AS "phone",
        g.id_card_no AS "idCardNo",
        g.gender::text AS "gender",
        g.remark AS "guestRemark",
        ci.check_in_at AS "checkInAt",
        ci.expected_check_out_at AS "expectedCheckOutAt",
        ci.stay_days AS "stayDays",
        ci.deposit_amount AS "depositAmount",
        ci.room_fee_amount AS "roomFeeAmount",
        ci.guest_count AS "guestCount",
        ci.remark AS "remark",
        ci.status::text AS "status",
        ci.created_at AS "createdAt"
      FROM check_ins ci
      INNER JOIN rooms r ON r.room_id = ci.room_id
      INNER JOIN room_types rt ON rt.room_type_id = r.room_type_id
      INNER JOIN guests g ON g.guest_id = ci.guest_id
      WHERE ci.hotel_id = ${user.hotelId!}::uuid
        AND ci.status = 'active'
      ORDER BY ci.check_in_at DESC, ci.created_at DESC
    `,
    prisma.room.findMany({
      where: {
        hotelId: user.hotelId!,
        status: RoomStatus.VACANT_CLEAN
      },
      orderBy: [
        {
          sortOrder: "asc"
        },
        {
          roomNo: "asc"
        }
      ],
      include: {
        roomType: true
      }
    }),
    prisma.hotel.findUniqueOrThrow({
      where: {
        id: user.hotelId!
      },
      include: {
        setting: true
      }
    })
  ]);

  const settings = serializeHotelSettings(hotel);

  return (
    <CheckInsClient
      initialCheckIns={checkIns.map(serializeCheckIn)}
      initialAvailableRooms={availableRooms.map((room) => ({
        roomId: room.roomId,
        roomNo: room.roomNo,
        floor: room.floor,
        roomTypeName: room.roomType.roomTypeName,
        basePrice: toNumber(room.roomType.basePrice) ?? 0,
        maxOccupancy: room.roomType.maxOccupancy
      }))}
      settings={{
        defaultCheckInTime: settings.defaultCheckInTime,
        defaultCheckOutTime: settings.defaultCheckOutTime,
        defaultDepositAmount: settings.defaultDepositAmount,
        enableDeposit: settings.enableDeposit
      }}
    />
  );
}
