import { OperationLogsClient } from "@/components/operation-logs/operation-logs-client";
import {
  listOperationLogEmployees,
  listOperationLogs,
  serializeOperationLog
} from "@/lib/operation-log";
import { requirePagePermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function OperationLogsPage() {
  const user = await requirePagePermission("operation-logs.view");

  const [logs, employees] = await Promise.all([
    listOperationLogs({
      hotelId: user.hotelId!
    }),
    listOperationLogEmployees(user.hotelId!)
  ]);

  return (
    <OperationLogsClient
      initialLogs={logs.map(serializeOperationLog)}
      employees={employees}
    />
  );
}
