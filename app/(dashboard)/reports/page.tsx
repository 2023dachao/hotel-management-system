import { ReportsClient } from "@/components/reports/reports-client";
import { hasPermission, requirePagePermission } from "@/lib/permissions";
import {
  getAllowedReportTypes,
  getReportData,
  getRoomTypeOptions,
  normalizeReportFilters
} from "@/lib/reports";
import { reportQuerySchema } from "@/lib/validations/report";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await requirePagePermission("reports.view");
  const reportTypeOptions = getAllowedReportTypes(user.permissions).map(
    (item) => ({
      value: item.value,
      label: item.label
    })
  );
  const firstReportType = reportTypeOptions[0]?.value ?? "daily";
  const filters = normalizeReportFilters(
    reportQuerySchema.parse({
      reportType: firstReportType
    })
  );

  const [initialReport, roomTypes] = await Promise.all([
    reportTypeOptions.length > 0 ? getReportData(user.hotelId!, filters) : null,
    getRoomTypeOptions(user.hotelId!)
  ]);

  return (
    <ReportsClient
      initialReport={initialReport}
      reportTypeOptions={reportTypeOptions}
      roomTypes={roomTypes}
      canExport={hasPermission(user, "reports.export")}
    />
  );
}
