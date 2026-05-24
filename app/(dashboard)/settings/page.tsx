import { SettingsClient } from "@/components/settings/settings-client";
import { hasPermission, requirePagePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { serializeHotelSettings } from "@/lib/settings-api";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePagePermission("settings.view");

  const hotel = await prisma.hotel.findUniqueOrThrow({
    where: {
      id: user.hotelId!
    },
    include: {
      setting: true
    }
  });

  return (
    <SettingsClient
      initialSettings={serializeHotelSettings(hotel)}
      canUpdate={hasPermission(user, "settings.update")}
    />
  );
}
