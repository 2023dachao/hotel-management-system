import { RoomTypeStatus } from "@prisma/client";
import { RoomsClient } from "@/components/rooms/rooms-client";
import { requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const user = await requirePagePermission("rooms.view");

  const [rooms, roomTypes] = await Promise.all([
    prisma.room.findMany({
      where: {
        hotelId: user.hotelId!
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
    prisma.roomType.findMany({
      where: {
        hotelId: user.hotelId!,
        status: RoomTypeStatus.ACTIVE
      },
      orderBy: [
        {
          sortOrder: "asc"
        },
        {
          roomTypeName: "asc"
        }
      ]
    })
  ]);

  return (
    <RoomsClient
      initialRooms={rooms.map((room) => ({
        roomId: room.roomId,
        roomNo: room.roomNo,
        roomTypeId: room.roomTypeId,
        roomTypeName: room.roomType.roomTypeName,
        floor: room.floor,
        status: room.status,
        remark: room.remark,
        updatedAt: room.updatedAt.toISOString()
      }))}
      roomTypes={roomTypes.map((roomType) => ({
        roomTypeId: roomType.roomTypeId,
        roomTypeName: roomType.roomTypeName
      }))}
      permissions={user.permissions}
    />
  );
}
