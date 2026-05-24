import { apiError, apiSuccess } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth";
import { validateBackupForHotel } from "@/lib/backup";
import { createOperationLog, getClientIp } from "@/lib/operation-log";
import { requirePlatformApiPermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { platformBackupValidateSchema } from "@/lib/validations/backup";

const requiredConfirmation = "我已了解恢复风险";

export async function POST(request: Request) {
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
    "platform-backups.restore-preview",
    "没有平台恢复预检权限"
  );

  if (permissionError) {
    return permissionError;
  }

  const body = await request.json().catch(() => null);
  const parsed = platformBackupValidateSchema.safeParse(body);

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

  if (parsed.data.confirmation !== requiredConfirmation) {
    return apiError(request, {
      status: 400,
      code: "CONFIRMATION_REQUIRED",
      message: `请完整输入“${requiredConfirmation}”后再执行恢复预检`
    });
  }

  const validation = validateBackupForHotel(
    parsed.data.backup,
    parsed.data.targetHotelId
  );

  await createOperationLog(prisma, {
    hotelId: parsed.data.targetHotelId,
    employeeId: user.employeeId,
    employeeName: user.employeeName,
    employeeRoles: user.roles.map((role) => role.roleName),
    moduleCode: "platform-backups",
    operationType: "RESTORE_VALIDATE",
    operationObject: parsed.data.targetHotelId,
    operationContent: validation.ok
      ? "平台恢复预检通过，未写入正式数据"
      : "平台恢复预检失败，未写入正式数据",
    ipAddress: getClientIp(request),
    remark: validation.errors.join("；") || null
  });

  return apiSuccess(request, {
    ...validation,
    writeApplied: false
  });
}
