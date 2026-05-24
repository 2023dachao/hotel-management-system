import { OperationLogsClient } from "@/components/operation-logs/operation-logs-client";
import {
  listOperationLogEmployees,
  listOperationLogs,
  serializeOperationLog
} from "@/lib/operation-log";
import { requirePlatformPagePermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function PlatformLogsPage() {
  await requirePlatformPagePermission("platform-logs.view");

  const [logs, employees] = await Promise.all([
    listOperationLogs({
      platformOnly: true
    }),
    listOperationLogEmployees(null, true)
  ]);

  return (
    <OperationLogsClient
      initialLogs={logs.map(serializeOperationLog)}
      employees={employees}
      endpoint="/api/platform/operation-logs"
      eyebrow="平台后台"
      title="平台操作日志"
      description="查看平台超级管理员登录、酒店管理、酒店账号和平台配置相关操作。平台日志与酒店业务日志分开展示。"
      platformMode
    />
  );
}
