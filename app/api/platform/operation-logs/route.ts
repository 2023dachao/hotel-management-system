import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  listOperationLogEmployees,
  listOperationLogs,
  serializeOperationLog,
  type OperationLogFilters
} from "@/lib/operation-log";
import { requirePlatformApiPermission } from "@/lib/permissions";
import { operationLogQuerySchema } from "@/lib/validations/operation-log";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return apiError(request, {
      status: 401,
      code: "AUTH_TOKEN_INVALID",
      message: "登录状态无效或已过期"
    });
  }

  const permissionError = requirePlatformApiPermission(
    request,
    user,
    "platform-logs.view",
    "没有查看平台操作日志权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const requestUrl = new URL(request.url);
  const parsed = operationLogQuerySchema.safeParse({
    employeeId: requestUrl.searchParams.get("employeeId") || undefined,
    moduleCode: requestUrl.searchParams.get("moduleCode") || undefined,
    operationType: requestUrl.searchParams.get("operationType") || undefined,
    startDate: requestUrl.searchParams.get("startDate") || undefined,
    endDate: requestUrl.searchParams.get("endDate") || undefined
  });

  if (!parsed.success) {
    return apiError(request, {
      status: 400,
      code: "VALIDATION_ERROR",
      message: "请求参数不合法",
      fields: parsed.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message
      }))
    });
  }

  const filters = {
    ...(parsed.data as OperationLogFilters),
    platformOnly: true
  };
  const [logs, employees] = await Promise.all([
    listOperationLogs(filters),
    listOperationLogEmployees(null, true)
  ]);

  return apiSuccess(request, {
    items: logs.map(serializeOperationLog),
    employees
  });
}
