import { redirect } from "next/navigation";
import { apiError } from "@/lib/api-response";
import { requireCurrentUser, type CurrentUser } from "@/lib/auth";
import { getDefaultPathForPermissions } from "@/lib/navigation";

export function hasPermission(user: CurrentUser, permissionCode: string) {
  return user.permissions.includes(permissionCode);
}

export function hasAnyPermission(
  user: CurrentUser,
  permissionCodes: string[]
) {
  return permissionCodes.some((permissionCode) =>
    hasPermission(user, permissionCode)
  );
}

export function requireApiPermission(
  request: Request,
  user: CurrentUser,
  permissionCode: string,
  message = "没有操作权限"
) {
  if (!user.isSuperAdmin && user.hotelId && hasPermission(user, permissionCode)) {
    return null;
  }

  return apiError(request, {
    status: 403,
    code: "PERMISSION_DENIED",
    message
  });
}

export function requirePlatformApiPermission(
  request: Request,
  user: CurrentUser,
  permissionCode: string,
  message = "没有平台管理权限"
) {
  if (user.isSuperAdmin && hasPermission(user, permissionCode)) {
    return null;
  }

  return apiError(request, {
    status: 403,
    code: "PERMISSION_DENIED",
    message
  });
}

export async function requirePagePermission(permissionCode: string) {
  const user = await requireCurrentUser();

  if (user.isSuperAdmin || !user.hotelId || !hasPermission(user, permissionCode)) {
    redirect(getDefaultPathForPermissions(user.permissions));
  }

  return user;
}

export async function requirePlatformPagePermission(permissionCode: string) {
  const user = await requireCurrentUser();

  if (!user.isSuperAdmin || !hasPermission(user, permissionCode)) {
    redirect(getDefaultPathForPermissions(user.permissions));
  }

  return user;
}
