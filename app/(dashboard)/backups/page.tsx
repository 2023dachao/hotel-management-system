import { BackupClient } from "@/components/backups/backup-client";
import { getBackupOverview } from "@/lib/backup";
import { hasPermission, requirePagePermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function BackupsPage() {
  const user = await requirePagePermission("backups.view");
  const overview = await getBackupOverview(user.hotelId!);

  return (
    <BackupClient
      mode="hotel"
      overview={overview}
      canExport={hasPermission(user, "backups.export")}
      canValidate={hasPermission(user, "backups.restore-preview")}
    />
  );
}
