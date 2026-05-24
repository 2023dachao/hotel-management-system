import { BackupClient } from "@/components/backups/backup-client";
import { getPlatformBackupOverview } from "@/lib/backup";
import { requirePlatformPagePermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function PlatformBackupsPage() {
  const user = await requirePlatformPagePermission("platform-backups.view");
  const overview = await getPlatformBackupOverview();
  const hotels = overview.map((item) => ({
    hotelId: item.hotelId,
    hotelName: item.hotelName
  }));

  return (
    <BackupClient
      mode="platform"
      overview={overview}
      hotels={hotels}
      canExport={user.permissions.includes("platform-backups.export")}
      canValidate={user.permissions.includes("platform-backups.restore-preview")}
    />
  );
}
