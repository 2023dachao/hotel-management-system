import { apiError } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import {
  buildBackupFilename,
  getBackupPackage,
  normalizeBackupFilters
} from "@/lib/backup";
import { createOperationLog, getClientIp } from "@/lib/operation-log";
import { requirePlatformApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { platformBackupExportQuerySchema } from "@/lib/validations/backup";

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
    "platform-backups.export",
    "没有平台备份导出权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const requestUrl = new URL(request.url);
  const parsed = platformBackupExportQuerySchema.safeParse({
    hotelId: requestUrl.searchParams.get("hotelId") || undefined,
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

  const filters = normalizeBackupFilters(parsed.data);

  try {
    const backup = await getBackupPackage(parsed.data.hotelId, filters);
    const filename = encodeURIComponent(
      buildBackupFilename(backup.hotel.name, filters)
    );

    await createOperationLog(prisma, {
      hotelId: parsed.data.hotelId,
      employeeId: user.employeeId,
      employeeName: user.employeeName,
      employeeRoles: user.roles.map((role) => role.roleName),
      moduleCode: "platform-backups",
      operationType: "BACKUP_EXPORT",
      operationObject: backup.hotel.name,
      operationContent: `平台导出指定酒店备份：${backup.hotel.name}`,
      ipAddress: getClientIp(request),
      remark: `日期范围：${filters.startDate ?? "全部"} 至 ${filters.endDate ?? "全部"}`
    });

    return new Response(JSON.stringify(backup, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message === "HOTEL_NOT_FOUND") {
      return apiError(request, {
        status: 404,
        code: "HOTEL_NOT_FOUND",
        message: "酒店不存在"
      });
    }

    throw error;
  }
}
