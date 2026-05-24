import {
  PlatformHotelsClient,
  type PlatformHotelItem
} from "@/components/platform/platform-hotels-client";
import { requirePlatformPagePermission } from "@/lib/permissions";
import { serializePlatformHotel } from "@/lib/platform-hotel-api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PlatformHotelsPage() {
  await requirePlatformPagePermission("platform-hotels.view");

  const hotels = await prisma.hotel.findMany({
    orderBy: {
      createdAt: "desc"
    },
    include: {
      _count: {
        select: {
          employees: true,
          rooms: true
        }
      }
    }
  });

  return (
    <PlatformHotelsClient
      initialHotels={hotels.map(serializePlatformHotel) as PlatformHotelItem[]}
    />
  );
}
