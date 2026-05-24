import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { EmployeeStatus, HotelStatus } from "@prisma/client";
import { jwtVerify, SignJWT } from "jose";
import { prisma } from "@/lib/prisma";

export const AUTH_COOKIE_NAME = process.env.AUTH_COOKIE_NAME ?? "hms_access_token";

type AuthTokenInput = {
  employeeId: string;
  hotelId: string | null;
  loginName: string;
  role: string | null;
  maxAge: number;
};

type AuthTokenPayload = {
  employeeId: string;
  hotelId?: string | null;
  loginName: string;
  role?: string | null;
};

export type CurrentUser = {
  employeeId: string;
  hotelId: string | null;
  hotelName: string | null;
  employeeName: string;
  loginName: string;
  phone: string | null;
  status: string;
  role: string | null;
  isSuperAdmin: boolean;
  roles: Array<{
    roleId: string;
    roleName: string;
  }>;
  permissions: string[];
};

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters.");
  }

  return new TextEncoder().encode(secret);
}

export function getAuthCookieMaxAge(rememberMe?: boolean) {
  if (rememberMe) {
    return 60 * 60 * 24 * 30;
  }

  return Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 60 * 60 * 8);
}

export async function createAuthToken(input: AuthTokenInput) {
  return new SignJWT({
    employeeId: input.employeeId,
    hotelId: input.hotelId,
    loginName: input.loginName,
    role: input.role
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(input.employeeId)
    .setIssuedAt()
    .setExpirationTime(`${input.maxAge}s`)
    .sign(getJwtSecret());
}

export async function verifyAuthToken(token: string) {
  try {
    const verified = await jwtVerify(token, getJwtSecret());
    return verified.payload as AuthTokenPayload;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = cookies().get(AUTH_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  const payload = await verifyAuthToken(token);

  if (!payload?.employeeId) {
    return null;
  }

  const employee = await prisma.employee.findUnique({
    where: {
      employeeId: payload.employeeId
    },
    include: {
      hotel: true,
      employeeRoles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: {
                  permission: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!employee || employee.status !== EmployeeStatus.ACTIVE) {
    return null;
  }

  const roles = employee.employeeRoles.map((employeeRole) => ({
    roleId: employeeRole.role.roleId,
    roleName: employeeRole.role.roleName
  }));
  const isSuperAdmin = roles.some((role) => role.roleName === "SUPER_ADMIN");

  if (
    !isSuperAdmin &&
    (!employee.hotel ||
      employee.hotel.status !== HotelStatus.ACTIVE ||
      !employee.hotelId ||
      employee.hotelId !== payload.hotelId)
  ) {
    return null;
  }

  const permissions = Array.from(
    new Set(
      employee.employeeRoles.flatMap((employeeRole) =>
        employeeRole.role.rolePermissions.map(
          (rolePermission) => rolePermission.permission.permissionCode
        )
      )
    )
  ).sort();

  return {
    employeeId: employee.employeeId,
    hotelId: employee.hotelId,
    hotelName: employee.hotel?.name ?? null,
    employeeName: employee.employeeName,
    loginName: employee.loginName,
    phone: employee.phone,
    status: employee.status.toLowerCase(),
    role: roles[0]?.roleName ?? null,
    isSuperAdmin,
    roles,
    permissions
  };
}

export async function requireCurrentUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
