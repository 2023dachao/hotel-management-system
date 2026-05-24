import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  canAccessReportType,
  getReportData,
  normalizeReportFilters
} from "@/lib/reports";
import { requireApiPermission } from "@/lib/permissions";
import { reportQuerySchema } from "@/lib/validations/report";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return apiError(request, {
      status: 401,
      code: "AUTH_TOKEN_INVALID",
      message: "登录状态无效或已过期"
    });
  }

  const permissionError = requireApiPermission(
    request,
    user,
    "reports.view",
    "没有查看报表权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const requestUrl = new URL(request.url);
  const parsed = reportQuerySchema.safeParse({
    reportType: requestUrl.searchParams.get("reportType") || undefined,
    startDate: requestUrl.searchParams.get("startDate") || undefined,
    endDate: requestUrl.searchParams.get("endDate") || undefined,
    roomTypeId: requestUrl.searchParams.get("roomTypeId") || undefined,
    paymentMethod: requestUrl.searchParams.get("paymentMethod") || undefined,
    status: requestUrl.searchParams.get("status") || undefined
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

  const filters = normalizeReportFilters(parsed.data);

  if (!canAccessReportType(user.permissions, filters.reportType)) {
    return apiError(request, {
      status: 403,
      code: "PERMISSION_DENIED",
      message: "没有查看该报表的权限"
    });
  }

  const report = await getReportData(user.hotelId!, filters);

  return apiSuccess(request, report);
}
